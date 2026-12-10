import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Example, Meaning } from '../words/entities/word.entity.js';
import { ExamplesController } from './examples.controller.js';
import { ExamplesService } from './examples.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Example, Meaning])],
  controllers: [ExamplesController],
  providers: [ExamplesService],
})
export class ExamplesModule {}
