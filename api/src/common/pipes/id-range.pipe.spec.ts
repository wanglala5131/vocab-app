import { NotFoundException } from '@nestjs/common';

import { INTEGER_MAX } from '../constants.js';
import { IdRangePipe } from './id-range.pipe.js';

describe('IdRangePipe', () => {
  const pipe = new IdRangePipe();

  it('returns the id when it is within range (boundaries: 1 and INTEGER_MAX)', () => {
    expect(pipe.transform(1)).toBe(1);
    expect(pipe.transform(INTEGER_MAX)).toBe(INTEGER_MAX);
  });

  it('throws NotFoundException when the id is below 1', () => {
    expect(() => pipe.transform(0)).toThrow(NotFoundException);
    expect(() => pipe.transform(-1)).toThrow(NotFoundException);
  });

  it('throws NotFoundException when the id is above INTEGER_MAX', () => {
    expect(() => pipe.transform(INTEGER_MAX + 1)).toThrow(NotFoundException);
  });
});
