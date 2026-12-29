import { ValidateIf } from 'class-validator';

/**
 * 可以不送，但不能送 null（回 400）。
 * `@IsOptional` 連 null 也跳過檢查，只適合資料庫可以是 NULL 的欄位
 */
export function OptionalNotNull(): PropertyDecorator {
  return ValidateIf((_, value) => value !== undefined);
}
