import { PartialType } from '@nestjs/swagger';

import { CreateExampleDto } from '../../meanings/dto/create-meaning.dto.js';

export class UpdateExampleDto extends PartialType(CreateExampleDto) {}
