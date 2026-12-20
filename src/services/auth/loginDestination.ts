import type { AppRole } from '../../types/common';
import { ROLE_BASE_PATH } from '../../data/navigation';

// Return only to an internal workspace path belonging to the authenticated role.
export function loginDestination(role: AppRole, from: unknown): string {
  const base = ROLE_BASE_PATH[role];
  if (!from || typeof from !== 'object') return base;
  const target = from as { pathname?: unknown; search?: unknown; hash?: unknown };
  const p = target.pathname;
  if (typeof p !== 'string' || !(p === base || p.startsWith(base + '/')) || /[\\%?#]/.test(p) || p.split('/').some(part=>part === '.' || part === '..') || p.includes('//')) return base;
  const search = typeof target.search === 'string' && target.search.startsWith('?') ? target.search : '';
  const hash = typeof target.hash === 'string' && target.hash.startsWith('#') ? target.hash : '';
  return p + search + hash;
}
