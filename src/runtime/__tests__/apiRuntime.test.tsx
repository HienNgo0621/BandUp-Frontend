import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { router } from '../../app/router';
import { STORAGE_KEYS } from '../../services/storage/storageKeys';

const student = { id: '57b59343-d1a5-4204-8e14-7a0a2bdfd1e1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE' };
const teacher = { id: '62b59343-d1a5-4204-8e14-7a0a2bdfd1e1', email: 'teacher@example.test', role: 'TEACHER', status: 'ACTIVE' };
const profile = (account = student, displayName: string | null = 'API Learner') => json({
  ...account, displayName, avatarUrl: null, createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T10:00:00Z',
});
const password = 'synthetic-password';
const me = '/api/v1/users/me';
const refresh = '/api/v1/auth/refresh';
const login = '/api/v1/auth/login';
const logout = '/api/v1/auth/logout';
const register = '/api/v1/auth/register';
const attemptHistory = '/api/v1/practice/attempts?page=1&pageSize=20';
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const error = (status: number, code: string, message = code) => json({ error: { code, message, details: [] } }, status);
const expired = () => error(401, 'UNAUTHENTICATED');
const message = () => json({ message: 'OK' });
const fetchApi = vi.fn<(path: string, init: RequestInit) => Promise<Response>>();
const testDom = (globalThis as typeof globalThis & { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;

function delayedResponse() {
  let respond!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { respond = resolve; });
  return { respond, pending };
}

function paths() {
  return fetchApi.mock.calls.map(([path]) => path);
}

async function start(path: string) {
  await router.navigate(path);
  return render(<StrictMode><App/></StrictMode>);
}

function noSession() {
  fetchApi.mockResolvedValueOnce(expired()).mockResolvedValueOnce(expired());
}

function emptyStudentHistory() {
  fetchApi.mockResolvedValueOnce(profile()).mockResolvedValueOnce(json({ items:[],page:1,pageSize:20,total:0 })).mockResolvedValueOnce(profile());
}

async function navigate(path: string) {
  await act(async () => { await router.navigate(path); });
}

async function submitLogin(email = student.email) {
  fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: password } });
  const button = screen.getByRole('button', { name: 'Log in' });
  fireEvent.click(button);
  return button;
}

async function submitRegistration() {
  fireEvent.change(await screen.findByLabelText('First name'), { target: { value: 'Sample' } });
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Learner' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: student.email } });
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

beforeEach(() => {
  vi.stubEnv('MODE', 'api');
  vi.stubEnv('VITE_API_BASE_URL', '/api/v1');
  // JSDOM's AbortSignal and Node's Request belong to different implementations.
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
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('API runtime composition', () => {
  it('checks the session before redirecting a guest and renders Writing without using stored mock identity', async () => {
    window.sessionStorage.setItem(STORAGE_KEYS.session, JSON.stringify({ userId: 'mock-admin', role: 'admin', issuedAt: Date.now() }));
    window.sessionStorage.setItem('bandup_dev_v2_session', JSON.stringify({ userId: 'mock-admin', role: 'admin', issuedAt: Date.now() }));
    window.sessionStorage.setItem('ep_uid', 'mock-admin');
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const initial = delayedResponse();
    fetchApi.mockReturnValueOnce(initial.pending).mockResolvedValueOnce(expired());
    await start('/workspace/admin/question-bank');
    expect(screen.getByText(/checking your session/i)).toBeVisible();
    expect(screen.queryByRole('heading', { name: /welcome back|question bank/i })).toBeNull();
    expect(router.state.location.pathname).toBe('/workspace/admin/question-bank');
    initial.respond(expired());
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(paths()).toEqual([me, refresh]);
    fetchApi.mockResolvedValueOnce(json({items:[],page:1,pageSize:12,total:0}));
    await navigate('/practice/writing');
    expect(screen.getByRole('heading', { name: 'Writing Practice' })).toBeVisible();
    expect(await screen.findByText('No exercises match these filters.')).toBeVisible();
    expect(screen.queryByText('Hotel Booking')).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('reports invalid API configuration without attempting to start the router', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '//invalid.test/api/v1');
    render(<App/>);
    expect(await screen.findByRole('heading', { name: 'API configuration error' })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(/valid service address/i);
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it('signs in once, waits for the official profile and stores no credentials or session in browser storage', async () => {
    noSession();
    const loginResponse = delayedResponse();
    const official = delayedResponse();
    fetchApi.mockReturnValueOnce(loginResponse.pending).mockReturnValueOnce(official.pending);
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    await start('/workspace/teacher/account');
    const button = await submitLogin(teacher.email);
    expect(button).toBeDisabled();
    fireEvent.submit(button.closest('form')!);
    // The login response cannot grant admin access. The verified profile supplies the role.
    loginResponse.respond(json({ ...teacher, role: 'ADMIN' }));
    await waitFor(() => expect(paths()).toEqual([me, refresh, login, me]));
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    official.respond(profile(teacher, 'API Teacher'));
    expect(await screen.findByRole('heading', { name: 'API Teacher' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/workspace/teacher/account');
    expect(fetchApi.mock.calls[2][1]).toMatchObject({
      method: 'POST', credentials: 'include', cache: 'no-store', body: JSON.stringify({ email: teacher.email, password }),
    });
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it.each([
    [401, 'INVALID_CREDENTIALS', /email address or password is incorrect/i],
    [403, 'ORIGIN_NOT_ALLOWED', /ORIGIN_NOT_ALLOWED/],
  ] as const)('reports login HTTP %i without refreshing or granting access', async (status, code, expected) => {
    noSession();
    fetchApi.mockResolvedValueOnce(error(status, code));
    await start('/login');
    await submitLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
    expect(paths()).toEqual([me, refresh, login]);
  });

  it('reports a login network failure and allows retry', async () => {
    noSession();
    fetchApi.mockRejectedValueOnce(new TypeError('test network failure'));
    await start('/login');
    await submitLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent(/service could not be reached/i);
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
    expect(paths()).toEqual([me, refresh, login]);
  });

  it('denies a successful login response when the official profile belongs to a different account', async () => {
    noSession();
    fetchApi.mockResolvedValueOnce(json(student)).mockResolvedValueOnce(profile(teacher));
    await start('/login');
    await submitLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent(/active account changed/i);
    expect(router.state.location.pathname).toBe('/login');
  });

  it('registers with only the documented fields and then logs in', async () => {
    noSession();
    fetchApi.mockResolvedValueOnce(json(student, 201)).mockResolvedValueOnce(json(student)).mockResolvedValueOnce(profile())
      .mockResolvedValueOnce(profile(student,'Sample Learner'));
    emptyStudentHistory();
    await start('/register/student');
    await submitRegistration();
    await waitFor(() => expect(router.state.location.pathname).toBe('/workspace/student'));
    expect(await screen.findByText('No submitted attempts on this page.')).toBeVisible();
    expect(paths()).toEqual([me, refresh, register, login, me, me, me, attemptHistory, me]);
    expect(fetchApi.mock.calls[2][1].body).toBe(JSON.stringify({ email: student.email, password }));
    expect(fetchApi.mock.calls[5][1]).toMatchObject({method:'PATCH',body:JSON.stringify({displayName:'Sample Learner'})});
    fireEvent.click(screen.getByRole('button',{name:'Account menu'}));
    expect(await screen.findByText('Sample Learner')).toBeVisible();
  });

  it('shows duplicate email and does not continue to login', async () => {
    noSession();
    fetchApi.mockResolvedValueOnce(error(409, 'EMAIL_TAKEN'));
    await start('/register/student');
    await submitRegistration();
    expect(await screen.findByRole('alert')).toHaveTextContent(/account already uses this email/i);
    expect(paths()).toEqual([me, refresh, register]);
  });

  it('reports a created account when subsequent login fails and offers a separate login action', async () => {
    noSession();
    fetchApi.mockResolvedValueOnce(json(student, 201)).mockResolvedValueOnce(error(401, 'INVALID_CREDENTIALS'));
    await start('/register/student');
    await submitRegistration();
    expect(await screen.findByText(/your account was created/i)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Go to log in' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(paths()).toEqual([me, refresh, register, login]);
  });

  it.each([
    [student, '/workspace/student'],
    [teacher, '/workspace/teacher'],
    [{ ...teacher, role: 'ADMIN' }, '/workspace/admin/question-bank'],
  ] as const)('restores $role and allows only the matching workspace', async (account, expectedPath) => {
    fetchApi.mockResolvedValueOnce(profile(account));
    if (account.role === 'ADMIN') fetchApi.mockResolvedValueOnce(profile(account))
      .mockResolvedValueOnce(json({ items:[],page:1,pageSize:20,total:0 })).mockResolvedValueOnce(profile(account));
    if (account.role === 'STUDENT') emptyStudentHistory();
    await start('/workspace/admin/question-bank');
    await waitFor(() => expect(router.state.location.pathname).toBe(expectedPath));
    const expectedTitle = account.role === 'ADMIN' ? 'Question Bank' : account.role === 'STUDENT' ? 'Welcome back, API' : 'Teacher / Volunteer Home';
    expect(await screen.findByRole('heading', { name: expectedTitle })).toBeVisible();
    if (account.role === 'ADMIN') {
      expect(await screen.findByText('No matching tests.')).toBeVisible();
      expect(paths()).toEqual([me,me,'/api/v1/admin/practice-tests?page=1&pageSize=20',me]);
    } else if (account.role === 'STUDENT') {
      expect(screen.getByRole('heading', { name: 'Target bands' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Edit targets' })).toBeDisabled();
      expect(await screen.findByText('No submitted attempts on this page.')).toBeVisible();
      expect(paths()).toEqual([me, me, attemptHistory, me]);
    } else expect(paths()).toEqual([me]);
  });

  it('restores a protected page after the access cookie is refreshed', async () => {
    fetchApi.mockResolvedValueOnce(expired()).mockResolvedValueOnce(message()).mockResolvedValueOnce(profile());
    await start('/workspace/student/account');
    expect(await screen.findByRole('heading', { name: 'API Learner' })).toBeVisible();
    expect(screen.getByLabelText('Email address')).toHaveValue(student.email);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByText(/password changes are unavailable/i)).toBeVisible();
    expect(paths()).toEqual([me, refresh, me]);
  });

  it.each(['network', 'server'] as const)('keeps the route pending after refresh fails due to %s and retries on demand', async kind => {
    fetchApi.mockResolvedValueOnce(expired());
    if (kind === 'network') fetchApi.mockRejectedValueOnce(new TypeError('test network failure'));
    else fetchApi.mockResolvedValueOnce(error(500, 'INTERNAL_ERROR'));
    await start('/workspace/student/account');
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to check your session/i);
    expect(screen.queryByRole('heading', { name: /welcome back|my account/i })).toBeNull();
    expect(router.state.location.pathname).toBe('/workspace/student/account');
    fetchApi.mockResolvedValueOnce(profile(student, null));
    fireEvent.click(screen.getByRole('button', { name: 'Check session again' }));
    expect(await screen.findByRole('heading', { name: student.email })).toBeVisible();
    expect(paths()).toEqual([me, refresh, me]);
  });

  it('keeps the account on failed logout, waits for confirmation, and isolates the next account', async () => {
    const confirmation = delayedResponse();
    fetchApi.mockResolvedValueOnce(profile()).mockResolvedValueOnce(error(403, 'ORIGIN_NOT_ALLOWED'))
      .mockReturnValueOnce(confirmation.pending).mockResolvedValueOnce(json({items:[],page:1,pageSize:20,total:0}))
      .mockResolvedValueOnce(json(teacher)).mockResolvedValueOnce(profile(teacher, 'API Teacher'));
    await start('/workspace/student/account');
    expect(await screen.findByRole('heading', { name: 'API Learner' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to sign out/i);
    expect(router.state.location.pathname).toBe('/workspace/student/account');
    expect(screen.getByLabelText('Email address')).toHaveValue(student.email);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Signing out…' })).toBeDisabled();
    expect(screen.getByLabelText('Email address')).toHaveValue(student.email);
    confirmation.respond(message());
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByText('No Listening exercises are currently available.')).toBeVisible();
    await navigate('/workspace/teacher/account');
    await submitLogin(teacher.email);
    expect(await screen.findByRole('heading', { name: 'API Teacher' })).toBeVisible();
    expect(screen.getByLabelText('Email address')).toHaveValue(teacher.email);
    expect(screen.queryByText('API Learner')).toBeNull();
    expect(paths()).toEqual([me, logout, logout, '/api/v1/practice/sections?page=1&pageSize=20&skill=LISTENING', login, me]);
  });

  it('keeps account recovery visible without sending an unsupported API request', async () => {
    noSession();
    await start('/forgot-password');
    expect(await screen.findByText(/password recovery is unavailable/i)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(paths()).toEqual([me, refresh]);
  });
});

describe('local account runtime regression', () => {
  it('keeps Mock Mode registration and activation on the local account flow', async () => {
    const originalUrl = window.location.href;
    testDom.reconfigure({ url: 'http://localhost:5190/' });
    vi.stubEnv('MODE', 'bandup');
    try {
      await start('/register/student');
      expect(await screen.findByRole('button', { name: 'Create test account' })).toBeEnabled();
      fireEvent.click(screen.getByRole('link', { name: 'Activate an existing test account' }));
      expect(await screen.findByRole('button', { name: 'Activate test account' })).toBeEnabled();
      expect(fetchApi).not.toHaveBeenCalled();
    } finally {
      cleanup();
      window.localStorage.clear();
      testDom.reconfigure({ url: originalUrl });
    }
  });

  it('keeps Legacy Mode registration on its email verification flow', async () => {
    vi.stubEnv('MODE', 'development');
    vi.stubEnv('DEV', true);
    await start('/register/student');
    expect(await screen.findByRole('button', { name: 'Continue to email verification' })).toBeEnabled();
    expect(fetchApi).not.toHaveBeenCalled();
  });
});
