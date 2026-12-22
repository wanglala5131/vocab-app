import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DemoModule } from '../demo/demo.module.js';
import { Meaning, Word } from '../words/entities/word.entity.js';
import { AiReviewService } from './ai-review.service.js';
import { Practice, PracticeError } from './entities/practice.entity.js';
import { PracticesController } from './practices.controller.js';
import { PracticesService } from './practices.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Practice, PracticeError, Word, Meaning]),
    DemoModule,
  ],
  controllers: [PracticesController],
  providers: [PracticesService, AiReviewService],
})
export class PracticesModule {}
