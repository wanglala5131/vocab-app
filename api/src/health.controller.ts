import { Public } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';

/** 確認後端啟動好了。不查資料庫，Container 叫醒時用來等 NestJS 準備好 */
@Controller('health')
export class HealthController {
  @Public()
  @Get()
  check() {
    return { status: 'ok' };
  }
}
