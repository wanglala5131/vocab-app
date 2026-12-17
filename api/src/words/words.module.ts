import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MeaningsModule } from '../meanings/meanings.module.js';
import { AiFillService } from './ai-fill.service.js';
import { Example, Link, Meaning, Word } from './entities/word.entity.js';
import { WordsController } from './words.controller.js';
import { WordsService } from './words.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Word, Link, Example, Meaning]),
    MeaningsModule,
  ],
  providers: [WordsService, AiFillService],
  controllers: [WordsController],
})
export class WordsModule {}
