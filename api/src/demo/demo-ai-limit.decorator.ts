import { applyDecorators, SetMetadata, UseInterceptors } from '@nestjs/common';

import {
  DEMO_AI_KIND,
  DemoAiLimitInterceptor,
} from './demo-ai-limit.interceptor.js';
import type { DemoAiUsageKind } from './demo-ai-usage.entity.js';

/** 這支 API 算 demo user 的一次 AI 補字（fill）或 AI 批改（grade） */
export const DemoAiLimit = (kind: DemoAiUsageKind) =>
  applyDecorators(
    SetMetadata(DEMO_AI_KIND, kind),
    UseInterceptors(DemoAiLimitInterceptor),
  );
