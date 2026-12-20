import type { BaseEntity, Skill } from './common';
import type { SubmissionVisibility } from './submission';
export type ForumVisibility = SubmissionVisibility;
export type PostModerationAction = 'warn' | 'hide' | 'delete';
export interface PostModerationRecord { action:PostModerationAction; reason:string; actorId:string; at:number }
export type ForumPostStatus = 'published' | 'hidden' | 'deleted' | 'draft';
export interface ForumTopic extends BaseEntity { id: string; key: string; title: string; description?: string }
export interface ForumPost extends BaseEntity { id: string; authorId: string; authorName?: string; title: string; body: string; skill?: Skill; topicId?: string; topicKey?: string; tags: string[]; imageRefs?: string[]; visibility: ForumVisibility; status: ForumPostStatus; moderation?: PostModerationRecord; submissionId?: string; reactionUserIds?: string[]; reactionCount?: number; commentCount?: number; shareCount?: number }
export interface ForumComment extends BaseEntity { id: string; postId: string; authorId: string; body: string; parentId?: string | null; hidden?: boolean; reactionUserIds?:string[] }
export interface ForumReaction { id: string; postId: string; userId: string; kind: string; createdAt: number }
export interface ForumReport extends BaseEntity { id: string; postId: string; reporterId: string; reason: string; detail: string; status: 'open' | 'resolved' | 'dismissed' }
export interface ForumShare { postId: string; count: number; lastSharedAt?: number }
