import { describe, expect, it } from 'vitest';
import { retiredWorkspaceTarget } from '../workspaceRedirects';

describe('retired workspace URL compatibility', () => {
  it.each(['study-plan', 'goals', 'progress', 'feedback'])('redirects Student %s to Home', (section) => {
    expect(retiredWorkspaceTarget('student', section)).toBe('/workspace/student');
  });
  it('preserves the practice-history anchor', () => {
    expect(retiredWorkspaceTarget('student', 'history')).toBe('/workspace/student#practice-history');
  });
  it('does not redirect active pages or other roles', () => {
    expect(retiredWorkspaceTarget('student', 'notes')).toBeUndefined();
    expect(retiredWorkspaceTarget('student', 'practice/reading')).toBeUndefined();
    expect(retiredWorkspaceTarget('teacher', 'feedback')).toBeUndefined();
    expect(retiredWorkspaceTarget('admin', 'history')).toBeUndefined();
  });
});
