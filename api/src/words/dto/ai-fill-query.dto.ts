import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class AiFillQueryDto {
  /**
   * 不看快取，重問 AI，並用新的答案取代快取
   *
   * @remarks 網址裡的值都是字串，只轉 `true`、`false`，其他的留給 `@IsBoolean` 回 400
   */
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  refetch?: boolean;
}
