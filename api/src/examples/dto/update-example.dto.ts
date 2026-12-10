import { PartialType } from '@nestjs/mapped-types';

import { CreateExampleDto } from '../../meanings/dto/create-meaning.dto.js';

export class UpdateExampleDto extends PartialType(CreateExampleDto) {}
