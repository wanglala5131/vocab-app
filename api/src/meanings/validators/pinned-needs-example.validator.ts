import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

import { CreateMeaningDto } from '../dto/create-meaning.dto.js';

@ValidatorConstraint({ name: 'pinned-needs-examples' })
export class PinnedNeedsExamples implements ValidatorConstraintInterface {
  validate(
    isPinned: boolean,
    validationArguments?: ValidationArguments,
  ): Promise<boolean> | boolean {
    const meaning = validationArguments?.object as CreateMeaningDto;
    return !isPinned || (meaning.examples?.length ?? 0) > 0;
  }
}
