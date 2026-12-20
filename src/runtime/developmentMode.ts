/// <reference types="vite/client" />
// Explicit mock development mode. Browser storage remains scoped to each origin.
export const DEVELOPMENT_ORIGINS = ['http://localhost:5190', 'http://localhost:3000'] as const;
export function isDevelopmentOrigin(origin: string) { return DEVELOPMENT_ORIGINS.some(value => value === origin); }
export function developmentRequested() { return import.meta.env.MODE === 'bandup'; }
export function developmentOrigin() { return typeof window !== 'undefined' && typeof window.location?.origin === 'string' && isDevelopmentOrigin(window.location.origin); }

export type ApplicationRuntime = 'api' | 'mock' | 'legacy' | 'blocked';
/** Local mock builds use the same composition as development. Legacy is explicit dev-only. */
export function resolveApplicationRuntime(mode: string, dev: boolean, origin: string): ApplicationRuntime {
  if (mode === 'api') return 'api';
  if (mode === 'bandup') return isDevelopmentOrigin(origin) ? 'mock' : 'blocked';
  if (dev && mode === 'development' && (origin === 'http://localhost:5173' || origin === 'http://127.0.0.1:5173')) return 'legacy';
  return 'blocked';
}
