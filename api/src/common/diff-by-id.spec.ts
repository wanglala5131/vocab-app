import { NotFoundException } from '@nestjs/common';

import { diffById } from './diff-by-id.js';

type Item = { id?: number; definition: string };

describe('diffById', () => {
  it('no id: create; known id: update; existing id not sent: delete', () => {
    const run: Item = { id: 1, definition: '跑步' };
    const manage: Item = { id: 2, definition: '經營' };
    const execute: Item = { definition: '執行' };
    expect(diffById([1, 2, 3], [run, manage, execute])).toEqual({
      toCreate: [execute],
      toUpdate: [run, manage],
      toDeleteIds: [3],
    });
  });

  it('nothing sent: deletes everything', () => {
    expect(diffById([1, 2], [])).toEqual({
      toCreate: [],
      toUpdate: [],
      toDeleteIds: [1, 2],
    });
  });

  it('nothing in the database: creates everything', () => {
    const items: Item[] = [{ definition: 'a' }, { definition: 'b' }];
    expect(diffById([], items)).toEqual({
      toCreate: items,
      toUpdate: [],
      toDeleteIds: [],
    });
  });

  it('an id that is not in the database: throws NotFoundException', () => {
    expect(() => diffById([1], [{ id: 99 }])).toThrow(NotFoundException);
  });
});
