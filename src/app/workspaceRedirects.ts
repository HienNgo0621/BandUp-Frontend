import type { AppRole } from '../types/common';

/** Retired Student pages remain compatible URL aliases, not standalone pages. */
export const RETIRED_STUDENT_PAGES = ['study-plan', 'goals', 'progress', 'feedback'] as const;

export function retiredWorkspaceTarget(role: AppRole, section: string): string | undefined {
  if (role !== 'student') return undefined;
  if (section === 'history') return '/workspace/student#practice-history';
  return RETIRED_STUDENT_PAGES.some(path => path === section) ? '/workspace/student' : undefined;
}
