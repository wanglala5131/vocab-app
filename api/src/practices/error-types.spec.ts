import { WordLanguage } from '../words/entities/word.entity.js';
import { normalizeErrorType } from './error-types.js';

describe('normalizeErrorType', () => {
  it.each([
    ['in the list', WordLanguage.Ja, 'particle', 'particle', null],
    ['other itself', WordLanguage.En, 'other', 'other', null],
    ['spaces around', WordLanguage.Ja, ' particle ', 'particle', null],
    ['uppercase', WordLanguage.En, 'Word-Choice', 'word-choice', null],
    ['not in any list', WordLanguage.Ja, 'grammar', 'other', 'grammar'],
    [
      'only in the other language',
      WordLanguage.Ja,
      'article',
      'other',
      'article',
    ],
    [
      'only in the other language',
      WordLanguage.En,
      'particle',
      'other',
      'particle',
    ],
  ])('%s: %s %s → %s', (_name, language, aiType, errorType, aiErrorType) => {
    expect(normalizeErrorType(language, aiType)).toEqual({
      errorType,
      aiErrorType,
    });
  });
});
