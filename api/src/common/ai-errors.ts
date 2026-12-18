import { AiModelError, AiOutputError } from '@nestjs/ai';
import {
  BadGatewayException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ResilienceTimeoutError } from '@nestjs/resilience';

import { APICallError } from 'ai';

/**
 * 把呼叫 AI 的錯誤轉成 HTTP 錯誤（2026-12-17 決定，見 design.md〈AI 補字〉）。
 * 額度用完 429；太忙、逾時、連不上 503；回答的格式不對 502；認不得的原樣丟出（最後是 500）
 */
export function throwAiError(error: unknown): never {
  if (error instanceof AiModelError) {
    if (
      error.cause instanceof APICallError &&
      (error.cause.statusCode ?? 500) >= 500
    ) {
      throw new ServiceUnavailableException(
        'AI is unavailable, please try again later',
      );
    }
    if (error.cause instanceof APICallError && error.cause.statusCode === 429) {
      throw new HttpException('AI quota exceeded', 429);
    }
    if (error.cause instanceof ResilienceTimeoutError) {
      throw new ServiceUnavailableException('AI took too long to respond');
    }
  } else if (error instanceof AiOutputError) {
    throw new BadGatewayException('AI returned an invalid answer');
  }
  throw error;
}
