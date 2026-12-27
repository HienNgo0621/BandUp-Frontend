import { apiAvatarProfile } from '../adapters/common';
import { ROLE_LABELS } from '../../data/navigation';
import type { AppRole } from '../../types/common';
import type { User } from '../../types/user';
import { failure, type DomainError, type Result } from '../domain/contracts';
import { decodeAuthMessage } from '../http/apiTransport';
import type { HttpTransport } from '../http/httpTransport';

const roles = { STUDENT: 'student', TEACHER: 'teacher', ADMIN: 'admin' } as const satisfies Record<string, AppRole>;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function decodeAccount(payload: unknown) {
  if (!payload || typeof payload !== 'object' ||
      !('id' in payload) || typeof payload.id !== 'string' || !uuid.test(payload.id) ||
      !('email' in payload) || typeof payload.email !== 'string' ||
      !('role' in payload) || typeof payload.role !== 'string' || !Object.hasOwn(roles, payload.role) ||
      !('status' in payload) || payload.status !== 'ACTIVE') return null;
  const value=payload as Record<string,unknown>;
  const teacherStatus=['NONE','PENDING','APPROVED','REJECTED'].includes(String(value.teacherStatus))?value.teacherStatus as User['teacherStatus']:value.teacherStatus===null?null:undefined;
  return { id: payload.id, email: payload.email, role: roles[payload.role as keyof typeof roles],teacherStatus,verified:value.verified===true };
}

function decodeAuthUser(payload: unknown) {
  const account = decodeAccount(payload);
  return account ? { ok: true as const, value: account } : failure('invalid-response', 'Invalid account response.');
}

function decodeProfile(payload: unknown): Result<User> {
  const account = decodeAccount(payload);
  if (!account || !payload || typeof payload !== 'object' ||
      !('displayName' in payload) || (payload.displayName !== null && typeof payload.displayName !== 'string') ||
      !('avatarUrl' in payload) || (payload.avatarUrl !== null && typeof payload.avatarUrl !== 'string') ||
      !('createdAt' in payload) || typeof payload.createdAt !== 'string' ||
      !('updatedAt' in payload) || typeof payload.updatedAt !== 'string') {
    return failure('invalid-response', 'Invalid profile response.');
  }
  const createdAt = Date.parse(payload.createdAt);
  const updatedAt = Date.parse(payload.updatedAt);
  if (!Number.isFinite(createdAt) || !Number.isFinite(updatedAt)) return failure('invalid-response', 'Invalid profile dates.');
  return { ok: true, value: {
    ...account, name: payload.displayName?.trim() || account.email, label: ROLE_LABELS[account.role], status: 'active',
    createdAt, updatedAt, profile: { joinedAt: createdAt, ...apiAvatarProfile(payload.avatarUrl) },
  } };
}

export function createApiAuthService(transport: HttpTransport) {
  const credentials = (email: string, password: string) => ({ email: email.trim(), password });
  return {
    login: (email: string, password: string) =>
      transport.request({ path: '/auth/login', method: 'POST', body: credentials(email, password), decode: decodeAuthUser }),
    register: (email: string, password: string) =>
      transport.request({ path: '/auth/register', method: 'POST', body: credentials(email, password), decode: decodeAuthUser }),
    registerTeacher: (email:string,password:string,displayName:string)=>transport.request({path:'/auth/register-teacher',method:'POST',body:{...credentials(email,password),displayName:displayName.trim()},decode:decodeAuthUser}),
    me: (signal?: AbortSignal) => transport.request({ path: '/users/me', decode: decodeProfile, signal }),
    updateDisplayName(displayName: string, signal?: AbortSignal) {
      const name = displayName.trim();
      if (!name || name.length > 100) return Promise.resolve(failure('validation', 'Enter a display name of up to 100 characters.'));
      return transport.request({ path: '/users/me', method: 'PATCH', body: { displayName: name }, decode: decodeProfile, signal });
    },
    logout: () => transport.request({ path: '/auth/logout', method: 'POST', decode: decodeAuthMessage }),
  };
}

export function apiAuthErrorMessage(error: DomainError) {
  switch (error.backend?.code) {
    case 'ACCOUNT_DEACTIVATED': return 'This account has been blocked. Please contact support.';
    case 'ORIGIN_NOT_ALLOWED': return 'This website is not authorized to sign in. Please contact support.';
    case 'RATE_LIMITED': return 'Too many requests. Please try again later.';
    case 'INVALID_CREDENTIALS': return 'The email address or password is incorrect.';
    case 'EMAIL_TAKEN': return 'An account already uses this email address.';
  }
  return error.message;
}
