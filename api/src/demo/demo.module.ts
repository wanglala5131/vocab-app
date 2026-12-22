import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { DemoService } from './demo.service.js';

@Module({
  imports: [ConfigModule],
  providers: [DemoService],
  exports: [DemoService],
})
export class DemoModule {}
