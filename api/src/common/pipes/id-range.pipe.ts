import { Injectable, NotFoundException, PipeTransform } from '@nestjs/common';

import { INTEGER_MAX } from '../constants.js';

@Injectable()
export class IdRangePipe implements PipeTransform {
  transform(value: number) {
    if (value > INTEGER_MAX || value < 1) {
      throw new NotFoundException('Not found');
    }
    return value;
  }
}
