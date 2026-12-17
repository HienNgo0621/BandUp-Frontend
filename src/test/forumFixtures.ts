import { submittedAt } from './practiceCatalogueFixtures';

export const forumSectionId='bf21b2c8-92a9-40b4-9c22-960d6cbe6576';
export const forumPostId='6ee672f7-e1d5-47dc-9b23-9ae747c49a9c';
export const forumQuestionId='69f17f39-73d8-41d3-bf93-37046ba90cc3';
export const forumAuthorId='27bdcb9e-057d-4617-9b41-8fb809228d1e';
export const forumCommentId='b96cc106-e51f-40ad-889b-4f3d1a7c6b54';
export const forumAnswerId='ec619d46-94a8-4a45-ad14-35af0dc33795';
export const forumRef={id:forumSectionId,skill:'WRITING',part:2,category:'DISCUSSION',title:'Community transport'};
export const forumQuestion={id:forumQuestionId,questionOrder:1,content:'Discuss transport choices.',imageUrl:null,cueCard:null,examinerAudioUrl:null,timeLimitSeconds:null};
export const publicForumSection={...forumRef,status:'ACTIVE',coverImageUrl:null,publishedAt:submittedAt,contentEditedAt:null,
  questionCount:1,publicSubmissionCount:1,mySubmissionCount:null,prepSeconds:null,suggestedMinutes:40,questions:[forumQuestion]};
export const forumBankSection={...forumRef,status:'DRAFT',coverImageUrl:null,publishedAt:null,contentEditedAt:null,questionCount:1,
  createdAt:submittedAt,updatedAt:submittedAt,questions:[forumQuestion],submissionCount:0,publishCheck:{ready:true,issues:[]}};
export const forumAuthor={id:forumAuthorId,displayName:'Fixture Author',avatarUrl:null,active:true};
export const forumPost={id:forumPostId,section:forumRef,author:forumAuthor,visibility:'PUBLIC',wordCount:2,commentCount:1,
  upvotes:2,myVote:false,editedAt:null,createdAt:submittedAt,excerpt:'Sample excerpt'};
export const forumPostDetail={...forumPost,deleted:false,durationSeconds:40,
  answers:[{id:forumAnswerId,question:forumQuestion,content:'Fixture response',wordCount:2,durationSeconds:null,audioUrl:null}],
  permissions:{canEdit:false,canChangeVisibility:false,canDelete:false,canComment:true,canVote:true}};
export const forumComment={id:forumCommentId,submissionId:forumPostId,parentId:null,answerId:null,author:forumAuthor,
  content:'Fixture feedback',deleted:false,upvotes:0,myVote:false,editedAt:null,createdAt:submittedAt};
