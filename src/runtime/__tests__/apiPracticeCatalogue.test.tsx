import { act, cleanup, configure, fireEvent, getConfig, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { router } from '../../app/router';
import {
  attemptId, catalogueError, catalogueJson, cataloguePage, catalogueSectionId, catalogueTestId,
  coverImageUrl, sectionDto, submittedAt, testDetailDto, testDto,
} from '../../test/practiceCatalogueFixtures';

const me = '/api/v1/users/me';
const refresh = '/api/v1/auth/refresh';
const tests = '/api/v1/practice/tests';
const sections = '/api/v1/practice/sections';
const reading = '/practice/reading';
const studentLibrary = '/workspace/student/practice/reading';
const fetchApi = vi.fn<(url: string, options: RequestInit) => Promise<Response>>();
const paths = () => fetchApi.mock.calls.map(([url]) => url);
const expired = () => catalogueError(401, 'UNAUTHENTICATED');
const firstStudent = { id: '35b59343-d1a5-4204-8e14-7a0a2bdfd1e1', email: 'first@example.test', role: 'STUDENT', status: 'ACTIVE' };
const nextStudent = { ...firstStudent, id: '45b59343-d1a5-4204-8e14-7a0a2bdfd1e1', email: 'next@example.test' };
const defaultAsyncTimeout = getConfig().asyncUtilTimeout;
const profile = (account: typeof firstStudent) => catalogueJson({
  ...account, displayName: null, avatarUrl: null, createdAt: submittedAt, updatedAt: submittedAt,
});

async function start(url: string) {
  await router.navigate(url);
  return render(<App/>);
}

function respondToCatalogue(respond: (url: URL) => Response | Promise<Response>) {
  fetchApi.mockImplementation(async path => {
    const url = new URL(path, 'https://frontend.example.test');
    return [me, refresh].includes(url.pathname) ? expired() : respond(url);
  });
}

function deferred() {
  let resolve!: (response: Response) => void;
  const pending = new Promise<Response>(respond => { resolve = respond; });
  return { pending, resolve };
}

beforeEach(() => {
  configure({ asyncUtilTimeout: 5000 });
  vi.stubEnv('MODE', 'api');
  vi.stubEnv('VITE_API_BASE_URL', '/api/v1');
  vi.stubGlobal('Request', class extends Request {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, { ...init, signal: undefined });
    }
  });
  vi.stubGlobal('fetch', fetchApi);
  fetchApi.mockReset();
});

afterEach(() => {
  cleanup();
  configure({ asyncUtilTimeout: defaultAsyncTimeout });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('API Practice Catalogue through application routes', () => {
  it('opens both lists and details, with navigable parts and read-only metadata', async () => {
    respondToCatalogue(url => {
      switch (url.pathname) {
        case sections: return catalogueJson(cataloguePage([sectionDto]));
        case tests: return catalogueJson(cataloguePage([testDto]));
        case `${tests}/${catalogueTestId}`: return catalogueJson(testDetailDto);
        case `${sections}/${catalogueSectionId}`: return catalogueJson(sectionDto);
        default: throw new Error('Unexpected route');
      }
    });
    await start(reading);
    const passage = await screen.findByRole('heading', { name: 'Synthetic passage', level: 2 });
    expect(within(passage.closest('article')!).getByText('Gap filling')).toBeVisible();
    expect(screen.queryByText('Hotel Booking')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Full test' }));
    const testLink = await screen.findByRole('link', { name: 'View details for Synthetic test' });
    expect(screen.getByRole('checkbox', { name: 'Gap filling' })).toBeDisabled();
    fireEvent.click(testLink);
    expect(await screen.findByText(/Default 60 min/)).toBeVisible();
    expect(document.querySelector(`img[src="${coverImageUrl}"]`)).toBeInTheDocument();
    expect(router.state.location.search).toContain(`test=${catalogueTestId}`);
    fireEvent.click(screen.getByRole('link', { name: 'View details for Synthetic passage' }));
    expect(await screen.findByRole('heading', { name: 'Synthetic passage', level: 1 })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Synthetic test' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Log in to start' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Back to catalogue' }));
    expect(await screen.findByRole('link', { name: 'View details for Synthetic test' })).toBeVisible();
    expect(paths()).toContain(`${sections}/${catalogueSectionId}`);
    expect(paths().some(path => path.includes('/attempts'))).toBe(false);
  });

  it('keeps the compact start control in the shared card and resets full-test facets without clearing search', async () => {
    respondToCatalogue(url => catalogueJson(url.pathname === tests ? cataloguePage([testDto]) : cataloguePage([sectionDto])));
    await start(reading);
    const passage = await screen.findByRole('heading', { name: sectionDto.title });
    const card = passage.closest('article')!;
    expect(within(card).getByText('Untimed')).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Start' }).parentElement).toHaveClass('reading-library-actions');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'synthetic' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Full test' }));
    expect(await screen.findByRole('heading', { name: testDto.title })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(await screen.findByRole('heading', { name: sectionDto.title })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'All passages' })).toBeChecked();
    expect(screen.getByRole('searchbox')).toHaveValue('synthetic');
    expect(paths()).toContain(`${sections}?page=1&pageSize=20&skill=READING&q=synthetic`);
  });

  it('uses server totals and resets the page when Backend filters change', async () => {
    respondToCatalogue(url => catalogueJson(cataloguePage([sectionDto], Number(url.searchParams.get('page')), 25)));
    await start(reading);
    expect(await screen.findByText('25 activities')).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'Next page' }));
    expect(await screen.findByText('Page 2 of 2')).toBeVisible();
    expect(paths()).toContain(`${sections}?page=2&pageSize=20&skill=READING`);
    fireEvent.click(screen.getByRole('radio', { name: 'Passage 2' }));
    expect(await screen.findByText('Page 1 of 2')).toBeVisible();
    expect(paths()).toContain(`${sections}?page=1&pageSize=20&skill=READING&part=2`);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Gap filling' }));
    expect(await screen.findByText('25 activities')).toBeVisible();
    expect(paths()).toContain(`${sections}?page=1&pageSize=20&skill=READING&part=2&questionType=GAP_FILLING`);
    expect(screen.queryByRole('radio', { name: 'Passage 4' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Filter by source' })).toBeDisabled();
  });

  it('shows loading, network error, retry, and a genuine empty result without mock content', async () => {
    const initial = deferred();
    const empty = deferred();
    let requests = 0;
    respondToCatalogue(() => ++requests === 1 ? initial.pending : requests === 2 ? Promise.reject(new TypeError('offline')) : empty.pending);
    await start('/practice/listening');
    expect(await screen.findByText('Loading practice activities…')).toBeVisible();
    initial.resolve(catalogueJson(cataloguePage([])));
    expect(await screen.findByText('No listening activities are available yet.')).toBeVisible();
    expect(screen.queryByText('Hotel Booking')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'coast' } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be reached/i);
    expect(screen.queryByText('No activities match these filters.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loading practice activities…')).toBeVisible();
    empty.resolve(catalogueJson(cataloguePage([])));
    expect(await screen.findByText('No activities match these filters.')).toBeVisible();
    const filteredUrl = `${sections}?page=1&pageSize=20&skill=LISTENING&q=coast`;
    expect(paths().filter(path => path === filteredUrl)).toHaveLength(2);
  });

  it('cancels stale responses when changing filters and leaving the route', async () => {
    const older = deferred();
    const leaving = deferred();
    respondToCatalogue(url => {
      if (url.pathname==='/api/v1/forum/sections') return catalogueJson(cataloguePage([]));
      if (!url.searchParams.has('q')) return older.pending;
      if (url.searchParams.get('q') === 'leave') return leaving.pending;
      return catalogueJson(cataloguePage([{ ...sectionDto, title: 'Filtered passage' }]));
    });
    await start(reading);
    const search = await screen.findByRole('searchbox');
    await waitFor(() => expect(paths().some(path => path.startsWith(sections))).toBe(true));
    const olderSignal = fetchApi.mock.calls[2][1].signal;
    fireEvent.change(search, { target: { value: 'filtered' } });
    expect(await screen.findByRole('heading', { name: 'Filtered passage' })).toBeVisible();
    expect(olderSignal?.aborted).toBe(true);
    await act(async () => { older.resolve(catalogueJson(cataloguePage([{ ...sectionDto, title: 'Obsolete passage' }]))); });
    expect(screen.queryByText('Obsolete passage')).toBeNull();
    fireEvent.change(search, { target: { value: 'leave' } });
    await waitFor(() => expect(paths().at(-1)).toContain('q=leave'));
    const leavingSignal = fetchApi.mock.calls.at(-1)?.[1].signal;
    await act(async () => { await router.navigate('/practice/speaking'); });
    expect(leavingSignal?.aborted).toBe(true);
    await act(async () => { leaving.resolve(catalogueJson(cataloguePage([sectionDto]))); });
    expect(screen.getByRole('heading', { name: 'Speaking Practice' })).toBeVisible();
    expect(await screen.findByText('No exercises match these filters.')).toBeVisible();
    expect(screen.queryByText(sectionDto.title)).toBeNull();
  });

  it('shows a missing detail and returns to the catalogue from a deep link', async () => {
    respondToCatalogue(url => url.pathname.endsWith(catalogueSectionId)
      ? catalogueError(404, 'NOT_FOUND') : catalogueJson(cataloguePage([sectionDto])));
    await start(`${reading}?section=${catalogueSectionId}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('This practice activity is unavailable.');
    fireEvent.click(screen.getByRole('link', { name: 'Back to catalogue' }));
    expect(await screen.findByRole('heading', { name: sectionDto.title })).toBeVisible();
    expect(router.state.location.search).toBe('');
  });

  it('isolates existing and pending personalized results across sign-out and a different login', async () => {
    let account = firstStudent;
    const old = deferred();
    fetchApi.mockImplementation(async path => {
      const url = new URL(path, 'https://frontend.example.test');
      if (url.pathname === me) return profile(account);
      if (url.pathname === '/api/v1/auth/logout') return catalogueJson({ message: 'Signed out' });
      if (url.pathname === '/api/v1/auth/login') {
        account = nextStudent;
        return catalogueJson(nextStudent);
      }
      if (url.pathname !== sections) throw new Error('Unexpected API route');
      if (url.searchParams.get('q') === 'old') return old.pending;
      const score = account.id === firstStudent.id ? 3 : 9;
      return catalogueJson(cataloguePage([{ ...sectionDto, myLastAttempt: { id: attemptId, score, maxScore: 13, submittedAt } }]));
    });
    await start(studentLibrary);
    expect(await screen.findByText(/Last submitted · 3\/13/)).toBeVisible();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'old' } });
    await waitFor(() => expect(paths().at(-1)).toContain('q=old'));
    const oldSignal = fetchApi.mock.calls.at(-1)?.[1].signal;
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(oldSignal?.aborted).toBe(true);
    await act(async () => { await router.navigate(studentLibrary); });
    fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: nextStudent.email } });
    fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'synthetic-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText(/Last submitted · 9\/13/)).toBeVisible();
    await act(async () => { old.resolve(catalogueJson(cataloguePage([{ ...sectionDto, title: 'Obsolete private passage' }]))); });
    expect(screen.queryByText(/Last submitted · 3\/13|Obsolete private passage/)).toBeNull();
    expect(router.state.location.pathname).toBe(studentLibrary);
  });

  it('keeps missing attempt deep links scoped to the protected workspace', async () => {
    fetchApi.mockResolvedValueOnce(profile(firstStudent)).mockResolvedValueOnce(profile(firstStudent))
      .mockResolvedValueOnce(catalogueError(404, 'NOT_FOUND'));
    await start(`${studentLibrary}?attempt=${attemptId}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('NOT_FOUND');
    expect(screen.getByRole('link', { name: 'Back to practice' })).toBeVisible();
    expect(paths()).toEqual([me, me, `/api/v1/practice/attempts/${attemptId}`]);
  });
});
