import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Meaning, Word } from '../words/entities/word.entity.js';
import { EmbeddingsService } from './embeddings.service.js';
import { MeaningsController } from './meanings.controller.js';
import { MeaningsService } from './meanings.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Meaning, Word])],
  exports: [MeaningsService, EmbeddingsService],
  controllers: [MeaningsController],
  providers: [MeaningsService, EmbeddingsService],
})
export class MeaningsModule {}
