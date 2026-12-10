import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Link, Word } from '../words/entities/word.entity.js';
import { LinksController } from './links.controller.js';
import { LinksService } from './links.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Link, Word])],
  controllers: [LinksController],
  providers: [LinksService],
})
export class LinksModule {}
