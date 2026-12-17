import { catalogueSectionId, catalogueTestId, submittedAt } from './practiceCatalogueFixtures';
import { practiceGroupId, practiceQuestionId } from './practiceAttemptFixtures';

export const bankTestId = catalogueTestId;
export const bankSectionId = catalogueSectionId;
export const bankGroupId = practiceGroupId;
export const bankQuestionId = practiceQuestionId;
export const secondBankSectionId = '39f6bfef-cfcc-4af4-bd23-bb1d50614d50';
export const secondBankGroupId = 'c924cb50-98bd-42fd-8bad-9533770bacd7';
export const secondBankQuestionId = '8531aaec-cc47-484b-8302-a6e17b53e2e5';
const fixtureBase = { status:'DRAFT', skill:'READING', coverImageUrl:null, deletedAt:null, createdAt:submittedAt, updatedAt:submittedAt } as const;
export const bankTestSummary = { ...fixtureBase,id:bankTestId,title:'Backend Reading test',topic:'Coast',sectionCount:1 };
export const bankSectionSummary = { ...fixtureBase,id:bankSectionId,title:'Backend passage',sectionOrder:null,practiceTest:null,groupCount:1 };
export const bankQuestionDto = { id:bankQuestionId,questionOrder:1,content:'The key word',questionData:{},answerData:{accepted:['shore']},explanation:null };
export const bankGroupDto = { id:bankGroupId,groupOrder:1,questionType:'GAP_FILLING',instruction:'Complete the sentence',content:null,imageUrl:null,sharedOptions:null,questions:[bankQuestionDto] };
export const bankSectionDto = {
  ...bankSectionSummary,practiceTestId:null,contentText:'Backend context for administrators.',audioUrl:null,
  groups:[bankGroupDto],totalUnits:1,editMode:'FULL',publishCheck:{ready:true,issues:[]},
};
export const bankTestDto = {
  ...bankTestSummary,sections:[{id:bankSectionId,title:bankSectionSummary.title,sectionOrder:1,units:1,status:'DRAFT'}],
  totalUnits:1,editMode:'FULL',publishCheck:{ready:false,issues:[{ code:'QUESTION_COUNT_INVALID',path:'sections',message:'A full test needs 40 question units.' }]},
};
