import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ReadingActivityCard } from '../components/public/ReadingActivityCard';
import { ReadingLibraryFrame } from '../components/public/ReadingLibraryLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Feedback } from '../components/ui/Feedback';
import { Icon } from '../components/ui/Icon';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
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

function useCatalogueRequest<T>(load: (signal: AbortSignal) => Promise<Result<T>>) {
  const [retry, setRetry] = useState(0);
  const [settled, setSettled] = useState<{ load: typeof load; retry: number; result: Result<T> }>();
  useEffect(() => {
    const controller = new AbortController();
    async function run() {
      let result: Result<T>;
      try { result = await load(controller.signal); }
      catch { result = failure('not-ready', 'Practice activities could not be loaded. Please try again.', true); }
      if (!controller.signal.aborted) setSettled({ load, retry, result });
    }
    void run();
    return () => controller.abort();
  }, [load, retry]);
  return {
    result: settled?.load === load && settled.retry === retry ? settled.result : undefined,
    retry: () => setRetry(value => value + 1),
  };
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
  const filtered = Boolean(q || part || questionType);
  const load = useCallback(async (signal: AbortSignal): Promise<Result<CataloguePage<CatalogueEntry>>> => {
    const result = kind === 'tests' ? await catalogue.listTests({ skill, page, q }, signal)
      : await catalogue.listSections({ skill, page, q, part, questionType }, signal);
    return result.ok && result.value.items.some(entry => entry.skill !== skill)
      ? failure('invalid-response', 'The practice response did not match the selected skill.') : result;
  }, [catalogue, kind, page, part, q, questionType, skill]);
  const { result, retry } = useCatalogueRequest(load);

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
    setParams(kind === 'tests' ? { view: 'tests' } : {});
  }
  function pageLink(index: number) {
    const next = new URLSearchParams(params);
    if (index === 1) next.delete('page');
    else next.set('page', String(index));
    return toSearch(next);
  }
  const headingAction = <nav className="workspace-actions" aria-label="Catalogue view">
    <Link className={`btn ${kind === 'sections' ? 'b1' : 'b4'}`} aria-current={kind === 'sections' ? 'page' : undefined} to={{ search: switchList('sections') }}>Sections</Link>
    <Link className={`btn ${kind === 'tests' ? 'b1' : 'b4'}`} aria-current={kind === 'tests' ? 'page' : undefined} to={{ search: switchList('tests') }}>Full tests</Link>
  </nav>;

  return <ReadingLibraryFrame skill={skill} headingAction={headingAction} filters={<>
    <label className="reading-filter-search"><span className="sr-only">Search activities</span><input className="inp" type="search" placeholder="Search activities" maxLength={100} value={search} onChange={event=>filterBy('q', event.target.value)}/></label>
    {kind === 'sections' && <>
      <fieldset><legend>{skill === 'Reading' ? 'Passage' : 'Part'}</legend>
        {Array.from({ length: partCount + 1 }, (_, index) => <label key={index}>
          <input type="radio" name="catalogue-part" checked={(part ?? 0) === index} onChange={()=>filterBy('part', index ? String(index) : '')}/>
          <span>{index ? cataloguePartLabel(skill, index) : skill === 'Reading' ? 'All passages' : 'All parts'}</span>
        </label>)}
      </fieldset>
      <label htmlFor="catalogue-question-type">Question type</label>
      <select className="inp" id="catalogue-question-type" value={questionType ?? ''} onChange={event=>filterBy('questionType', event.target.value)}>
        <option value="">All question types</option>
        {Object.entries(catalogueQuestionTypes).map(([value, label])=><option key={value} value={value}>{label}</option>)}
      </select>
    </>}
    {filtered && <Button variant="outline" size="sm" onClick={resetFilters}>Reset filters</Button>}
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
  const label = 'part' in entry
    ? entry.part === null ? 'Standalone section' : cataloguePartLabel(entry.skill, entry.part)
    : 'Full test';
  return <ReadingActivityCard title={entry.title} skill={entry.skill} coverUrl={entry.coverUrl} label={label}
    metadata={[`${entry.questionCount} questions`, ('topic' in entry ? entry.topic : entry.test?.title) ?? '']}
    questionTypes={'questionTypes' in entry ? entry.questionTypes.map(type => catalogueQuestionTypes[type]) : undefined}>
    <Link className="btn b1" aria-label={`View details for ${entry.title}`} to={{ search: to }}>View details</Link>
    <LastAttempt entry={entry}/>
  </ReadingActivityCard>;
}

function LastAttempt({ entry }: { entry: CatalogueEntry }) {
  const result = entry.lastAttempt;
  if (!result) return null;
  return <small className="reading-card-history">Last submitted · {'band' in result ? `Band ${result.band}` : `${result.score}/${result.maxScore}`} · <time dateTime={result.submittedAt}>{result.submittedAt.slice(0, 10)}</time></small>;
}

function CatalogueDetails({ skill, kind, id, catalogue }: {
  skill: ObjectiveSkill; kind: DetailKind; id: string; catalogue: PracticeCatalogueRepository;
}) {
  const [params] = useSearchParams();
  const load = useCallback(async (signal: AbortSignal): Promise<Result<Detail>> => {
    const result = kind === 'test' ? await catalogue.test(id, signal) : await catalogue.section(id, signal);
    return result.ok && result.value.skill !== skill ? failure('not-found', 'This activity is unavailable for this skill.') : result;
  }, [catalogue, id, kind, skill]);
  const { result, retry } = useCatalogueRequest(load);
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
    <Feedback tone="info">Starting a practice attempt is not integrated in API mode yet.</Feedback>
  </>;
}
