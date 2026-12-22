import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { concatMap, type Observable } from 'rxjs';

import type { DemoAiUsageKind } from './demo-ai-usage.entity.js';
import { DemoService } from './demo.service.js';

/** @DemoAiLimit 貼在方法上的值的 key */
export const DEMO_AI_KIND = 'demoAiKind';

/**
 * demo user 的 AI 次數限制：方法執行前檢查次數，成功回傳後記一次。
 * 方法丟錯誤時不記。一般使用者兩邊都會直接跳過（在 DemoService 判斷）
 */
@Injectable()
export class DemoAiLimitInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly demoService: DemoService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const kind = this.reflector.get<DemoAiUsageKind>(
      DEMO_AI_KIND,
      context.getHandler(),
    );

    await this.demoService.checkAiQuota(kind);

    // 等記錄寫完才回應，前端接著查剩幾次時才會是新的數字
    return next.handle().pipe(
      concatMap(async (body: unknown) => {
        await this.demoService.recordAiUsage(kind);
        return body;
      }),
    );
  }
}
