import type { UserRole } from '../../types/common';
import type { ForumPost } from '../../types/forum';

export function canReadForumVisibility(role: UserRole, viewerId: string | null, authorId: string, visibility: unknown): boolean {
  if (typeof visibility !== 'string' || !['PUBLIC', 'PRIVATE', 'TEACHER_ONLY', 'ONLY_ME'].includes(visibility)) return false;
  if (visibility === 'PUBLIC') return true;
  const authenticated = role !== 'guest' && Boolean(viewerId);
  if (!authenticated) return false;
  if (viewerId === authorId) return true;
  // Legacy audiences are restricted to their owner; never widen them silently.
  return visibility === 'PRIVATE' && role === 'admin';
}

export const FORUM_ARCHIVE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export function forumArchivedAt(post:ForumPost,now=Date.now()){
  if(post.status!=='hidden'&&post.status!=='deleted')return undefined;
  const at=post.updatedAt;
  return typeof at==='number'&&at>0&&at<=now&&now-at<FORUM_ARCHIVE_RETENTION_MS?at:undefined;
}
// All list, topic, detail and workspace paths share both state and visibility.
// The archive never exposes expired or legacy owner-only posts.
export function canReadForumPost(role: UserRole, viewerId: string | null, post: ForumPost, mode: 'published' | 'moderation' = 'published'): boolean {
  const permittedState = post.status === 'published' || (mode === 'moderation' && role === 'admin' &&
    (post.status==='draft'||forumArchivedAt(post)!==undefined));
  return permittedState && canReadForumVisibility(role, viewerId, post.authorId, post.visibility);
}

// UC-21 establishes selection before publication. API-FORUM-08 explicitly
// defers conditions for changes after publication; this is not a publish action.
export function canSelectDraftVisibility(role: UserRole, viewerId: string | null, post: ForumPost): boolean {
  return role === 'student' && Boolean(viewerId) && viewerId === post.authorId && post.status === 'draft';
}

/** Describe the recorded audience without widening its authorization. */
export function forumVisibilityLabel(visibility: unknown): string {
  if (visibility === 'PUBLIC') return 'Public';
  if (visibility === 'PRIVATE' || visibility === 'ONLY_ME' || visibility === 'TEACHER_ONLY') return 'Private';
  return 'Restricted';
}
