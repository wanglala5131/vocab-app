import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

import type { CreateWordDto } from '../../words/dto/create-word.dto.js';
import type { CreateMeaningDto } from '../dto/create-meaning.dto.js';
import { isPartOfSpeechAllowed } from '../part-of-speech.js';

/**
 * 掛在 CreateWordDto 的 meanings 上：每個意思的詞性都要符合單字的語言。
 * 一定要掛在單字這一層：意思自己的 DTO 只看得到自己，看不到外層的 language
 */
@ValidatorConstraint({ name: 'part-of-speech-matches-language' })
export class PartOfSpeechMatchesLanguage implements ValidatorConstraintInterface {
  validate(
    meanings: CreateMeaningDto[] | undefined,
    validationArguments?: ValidationArguments,
  ): boolean {
    const word = validationArguments?.object as CreateWordDto;
    // 格式不對（不是陣列）交給 @IsArray 回報，這裡不重複報錯
    if (!Array.isArray(meanings)) {
      return true;
    }
    return meanings.every((meaning) =>
      isPartOfSpeechAllowed(word.language, meaning?.partOfSpeech),
    );
  }
}
