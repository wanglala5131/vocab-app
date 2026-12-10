import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Meaning, Word } from '../words/entities/word.entity.js';
import { MeaningsController } from './meanings.controller.js';
import { MeaningsService } from './meanings.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Meaning, Word])],
  exports: [MeaningsService],
  controllers: [MeaningsController],
  providers: [MeaningsService],
})
export class MeaningsModule {}
