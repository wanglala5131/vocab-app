import { ApiProperty } from '@nestjs/swagger';

import { DemoAiUsageDto } from '../../demo/dto/demo-ai-usage.dto.js';

/** GET /auth/me 的回應：使用者，加上 demo user 的 AI 次數 */
export class MeDto {
  @ApiProperty({ example: 5 })
  id: number;

  @ApiProperty({ example: 'me@example.com' })
  email: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({
    description: 'demo user 的到期時間；一般使用者是 null',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  demoExpiresAt: Date | null;

  @ApiProperty({
    description: 'demo user 的 AI 次數；一般使用者沒有限制，是 null',
    type: DemoAiUsageDto,
    nullable: true,
  })
  aiUsage: DemoAiUsageDto | null;
}
