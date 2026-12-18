import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

import { INTEGER_MAX } from '../../common/constants.js';

export class CreatePracticeDto {
  /** 練哪個字 */
  @IsInt()
  @Min(1)
  @Max(INTEGER_MAX)
  wordId: number;

  /** 練哪個意思，要是這個字的意思。可以不指定 */
  @IsInt()
  @Min(1)
  @Max(INTEGER_MAX)
  @IsOptional()
  meaningId?: number;

  /** 自己寫的造句 */
  @IsString()
  @IsNotEmpty()
  sentence: string;
}
