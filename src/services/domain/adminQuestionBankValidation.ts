import type { JsonValue } from '../../types/common';
import { isCatalogueQuestionType, type CatalogueQuestionType } from './practiceCatalogue';
import { practiceUuid } from './practiceAttempt';
import {
  bankMediaUrl, bankPlacements, bankSkills, bankStatuses, bankUsesSharedChoices,
  type BankCommand, type BankGroupInput, type BankQuestionInput, type BankSectionQuery,
} from './adminQuestionBank';

export const bankText = (value: string, max: number) => value.trim().length > 0 && value.length <= max;
const optionalText = (value: string | null | undefined, max: number) => value == null || bankText(value, max);
const optionalMedia = (value: string | null | undefined) => value == null || Boolean(bankMediaUrl(value));
const validSkill = (value: unknown) => bankSkills.some(skill => skill === value);
const distinct = (values: string[]) => new Set(values).size === values.length;

export function bankChoiceKeys(value: JsonValue | undefined, min = 2, max = 50, textLimit = 1000, allowEmptyText = false): string[] | undefined {
  if (!Array.isArray(value) || value.length < min || value.length > max) return;
  const keys: string[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.key !== 'string' || !bankText(item.key, 10)
        || typeof item.text !== 'string' || (!allowEmptyText && !item.text.trim()) || item.text.length > textLimit
        || Object.keys(item).some(field => field !== 'key' && field !== 'text')) return;
    keys.push(item.key);
  }
  if (distinct(keys)) return keys;
}

export function validateBankQuestion(type: CatalogueQuestionType, input: BankQuestionInput, sharedOptions: JsonValue) {
  if (!bankText(input.content, 2000) || (input.explanation !== null && input.explanation.length > 5000)) {
    return 'Enter question text up to 2,000 characters and an explanation up to 5,000 characters.';
  }
  const { questionData, answerData } = input;
  const hasOnly = (data: Record<string, unknown>, allowed: string[]) => Object.keys(data).length === allowed.length && allowed.every(key => Object.hasOwn(data, key));
  if (type === 'TRUE_FALSE_NOT_GIVEN' || type === 'YES_NO_NOT_GIVEN') {
    const values = type === 'TRUE_FALSE_NOT_GIVEN' ? ['TRUE', 'FALSE', 'NOT_GIVEN'] : ['YES', 'NO', 'NOT_GIVEN'];
    return hasOnly(questionData, []) && hasOnly(answerData, ['value']) && typeof answerData.value === 'string' && values.includes(answerData.value)
      ? undefined : 'Select a valid answer.';
  }
  if (type === 'GAP_FILLING') {
    return hasOnly(questionData, []) && hasOnly(answerData, ['accepted']) && Array.isArray(answerData.accepted)
      && answerData.accepted.length >= 1 && answerData.accepted.length <= 20
      && answerData.accepted.every(value => typeof value === 'string' && bankText(value, 200))
      ? undefined : 'Enter 1 to 20 answer variants, one per line, up to 200 characters each.';
  }
  if (type === 'OTHER') return 'This question type does not have a supported Student answer control.';
  if (type === 'MULTIPLE_CHOICE_MULTIPLE') {
    const keys = bankChoiceKeys(questionData.options, 3, 10);
    const count = questionData.selectCount;
    return hasOnly(questionData, ['options', 'selectCount']) && hasOnly(answerData, ['keys']) && keys
      && typeof count === 'number' && Number.isInteger(count) && count >= 2 && count <= 9 && count < keys.length
      && Array.isArray(answerData.keys) && answerData.keys.length === count
      && answerData.keys.every(key => typeof key === 'string' && keys.includes(key))
      && new Set(answerData.keys).size === count ? undefined : 'Enter 3 to 10 choices and the exact number of distinct correct choices.';
  }
  const single = type === 'MULTIPLE_CHOICE_SINGLE';
  const shared = sharedOptions && typeof sharedOptions === 'object' && !Array.isArray(sharedOptions) ? sharedOptions.options : undefined;
  const keys = single ? bankChoiceKeys(questionData.options, 2, 10) : bankChoiceKeys(shared, 2, 50, 1000, type === 'MAP_DIAGRAM');
  return hasOnly(questionData, single ? ['options'] : []) && hasOnly(answerData, ['key'])
    && typeof answerData.key === 'string' && keys?.includes(answerData.key) ? undefined : 'Enter valid choices and select one correct answer.';
}

function validateGroup(input: Partial<BankGroupInput>, type: CatalogueQuestionType) {
  if (input.instruction !== undefined && !bankText(input.instruction, 5000)) return 'Enter an instruction up to 5,000 characters.';
  if (!optionalMedia(input.imageUrl) || (type === 'MAP_DIAGRAM' && input.imageUrl === null)) return 'Use a valid, already uploaded HTTPS image for the diagram.';
  if (input.sharedOptions !== undefined) {
    const shared = input.sharedOptions;
    if (bankUsesSharedChoices(type)) {
      if (!shared || typeof shared !== 'object' || Array.isArray(shared) || typeof shared.allowReuse !== 'boolean'
        || Object.keys(shared).some(key => key !== 'options' && key !== 'allowReuse')
        || !bankChoiceKeys(shared.options, 2, 50, 1000, type === 'MAP_DIAGRAM')) return 'Enter 2 to 50 shared choices with distinct keys.';
    } else if (type !== 'OTHER' && shared !== null) return 'This question type does not use shared choices.';
  }
}

export function validateBankQuery(query: BankSectionQuery) {
  return Number.isSafeInteger(query.page) && query.page > 0 && (!query.skill || validSkill(query.skill))
    && (!query.status || bankStatuses.includes(query.status)) && (!query.q || bankText(query.q.trim(), 100))
    && (!query.placement || bankPlacements.includes(query.placement)) && (!query.practiceTestId || practiceUuid.test(query.practiceTestId));
}

export function validateBankCommand(command: BankCommand): string | undefined {
  if ('id' in command && !practiceUuid.test(command.id)) return 'The selected resource ID is invalid.';
  if ('sectionId' in command && !practiceUuid.test(command.sectionId)) return 'The parent section ID is invalid.';
  switch (command.action) {
    case 'createTest':
    case 'updateTest':
    case 'createSection':
    case 'updateSection': {
      const input = command.input;
      if (!Object.keys(input).length) return 'Make a change before saving.';
      if (input.title !== undefined && !bankText(input.title, 200)) return 'Enter a title up to 200 characters.';
      if (input.skill !== undefined && !validSkill(input.skill)) return 'Choose Reading or Listening.';
      if (command.action === 'createTest' || command.action === 'updateTest') {
        if (!optionalText(command.input.topic, 100)) return 'Enter a topic up to 100 characters.';
      } else if (command.action === 'createSection' || command.action === 'updateSection') {
        if (!optionalText(command.input.contentText, 50000)) return 'Enter passage text up to 50,000 characters.';
        if (!optionalMedia(command.input.audioUrl)) return 'Use an existing HTTPS audio URL from Backend storage.';
        if (command.action === 'createSection') {
          if (command.input.skill === 'READING' && !command.input.contentText) return 'A Reading section needs a passage.';
          if (command.input.skill === 'LISTENING' && !command.input.audioUrl) return 'A Listening section needs an existing uploaded recording.';
        }
      }
      return;
    }
    case 'createGroup':
      if (!isCatalogueQuestionType(command.input.questionType) || command.input.questionType === 'OTHER') return 'Choose a supported question type.';
      if (bankUsesSharedChoices(command.input.questionType) && !command.input.sharedOptions) return 'Enter shared choices for this question type.';
      if (command.input.questionType === 'MAP_DIAGRAM' && !command.input.imageUrl) return 'A diagram needs an existing uploaded image.';
      return validateGroup(command.input, command.input.questionType);
    case 'updateGroup':
      if (!Object.keys(command.input).length) return 'Make a change before saving.';
      return validateGroup(command.input, command.questionType);
    case 'createQuestion':
    case 'updateQuestion':
      return validateBankQuestion(command.questionType, command.input, command.sharedOptions);
    case 'status':
      return command.status === 'ACTIVE' || command.status === 'INACTIVE' ? undefined : 'Choose Active or Inactive.';
    case 'cover':
      return optionalMedia(command.coverImageUrl) ? undefined : 'Use an existing HTTPS cover URL from Backend storage.';
    case 'placement':
      return command.practiceTestId === null || practiceUuid.test(command.practiceTestId) ? undefined : 'The destination test ID is invalid.';
    case 'sectionOrder':
    case 'groupOrder':
    case 'questionOrder':
      return distinct(command.ids) && command.ids.every(id => practiceUuid.test(id)) ? undefined : 'Order must contain distinct resource IDs.';
    case 'delete':
    case 'restore':
      return;
  }
}
