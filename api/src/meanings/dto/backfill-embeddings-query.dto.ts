import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class BackfillEmbeddingsQueryDto {
  /**
   * 先把這個使用者所有意思的向量清掉，再從頭補算（懷疑向量對不上時用）
   *
   * @remarks 網址裡的值都是字串，只轉 `true`、`false`，其他的留給 `@IsBoolean` 回 400
   */
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  all?: boolean;
}
