import { ApiProperty } from '@nestjs/swagger';

/** 一種 AI 功能用了幾次、最多幾次 */
export class DemoAiUsageCountDto {
  @ApiProperty({ example: 2 })
  used: number;

  @ApiProperty({ example: 5 })
  limit: number;
}

/** demo user 的 AI 補字、AI 批改各用了幾次 */
export class DemoAiUsageDto {
  @ApiProperty({ type: DemoAiUsageCountDto })
  fill: DemoAiUsageCountDto;

  @ApiProperty({ type: DemoAiUsageCountDto })
  grade: DemoAiUsageCountDto;
}
