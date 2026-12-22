import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DemoModule } from '../demo/demo.module.js';
import { MeaningsModule } from '../meanings/meanings.module.js';
import { AiFillService } from './ai-fill.service.js';
import { AiFill } from './entities/ai-fill.entity.js';
import { JaPitchAccent } from './entities/ja-pitch-accent.entity.js';
import { Example, Link, Meaning, Word } from './entities/word.entity.js';
import { PitchAccentsService } from './pitch-accents.service.js';
import { SearchService } from './search.service.js';
import { WordsController } from './words.controller.js';
import { WordsService } from './words.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Word,
      Link,
      Example,
      Meaning,
      AiFill,
      JaPitchAccent,
    ]),
    MeaningsModule,
    DemoModule,
  ],
  providers: [WordsService, AiFillService, PitchAccentsService, SearchService],
  controllers: [WordsController],
})
export class WordsModule {}
