import { ApiProperty } from '@nestjs/swagger';

/** 登入頁顯示的試用人數 */
export class DemoStatusDto {
  @ApiProperty({ description: '還沒過期的 demo user 有幾個', example: 12 })
  active: number;

  @ApiProperty({ description: '同時最多幾個', example: 20 })
  max: number;

  @ApiProperty({
    description:
      '滿了的時候，最快什麼時候會空出位置（最早的到期時間）；沒滿是 null',
    type: String,
    format: 'date-time',
    nullable: true,
    example: null,
  })
  nextSlotAt: Date | null;
}
