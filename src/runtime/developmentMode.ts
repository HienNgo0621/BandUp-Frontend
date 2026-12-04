/// <reference types="vite/client" />
// Explicit mock development mode. Browser storage remains scoped to each origin.
export const DEVELOPMENT_ORIGINS = ['http://localhost:5190', 'http://localhost:3000'] as const;
export function isDevelopmentOrigin(origin: string) { return DEVELOPMENT_ORIGINS.some(value => value === origin); }
export function developmentRequested() { return import.meta.env.DEV && import.meta.env.MODE === 'bandup'; }
export function developmentOrigin() { return import.meta.env.DEV && typeof window !== 'undefined' && isDevelopmentOrigin(window.location.origin); }
