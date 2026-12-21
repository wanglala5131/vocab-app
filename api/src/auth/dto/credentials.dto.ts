import { ApiProperty } from '@nestjs/swagger';

import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

/** 登入用：只檢查格式，密碼長度不檢查（規則改了，舊密碼還是要能登入） */
export class SignInDto {
  @ApiProperty({ example: 'me@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'correct horse battery' })
  @IsString()
  @MaxLength(128)
  password: string;
}

/** 註冊用：email 去掉前後空白、轉小寫；密碼 8–128 個字 */
export class RegisterDto extends SignInDto {
  @ApiProperty({
    example: 'correct horse battery',
    minLength: 8,
    maxLength: 128,
  })
  @IsString()
  @Length(8, 128)
  declare password: string;
}
