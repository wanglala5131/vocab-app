import { NotFoundException } from '@nestjs/common';

export interface IdDiff<T> {
  /** 沒有 id：新增 */
  toCreate: T[];
  /** 有 id，資料庫也有：更新 */
  toUpdate: (T & { id: number })[];
  /** 資料庫有，但沒送來：刪除 */
  toDeleteIds: number[];
}

/**
 * 比對資料庫現有的 id 和送來的資料，分成新增、更新、刪除。
 * 送來的 id 不在 existingIds 裡就丟 NotFoundException（可能是別人的資料）
 */
export function diffById<T extends { id?: number }>(
  existingIds: number[],
  items: T[],
): IdDiff<T> {
  const idDiff: IdDiff<T> = {
    toCreate: [],
    toUpdate: [],
    toDeleteIds: [],
  };

  for (const item of items) {
    if (!item.id) {
      idDiff.toCreate.push(item);
    }
    if (item.id && !existingIds.includes(item.id)) {
      throw new NotFoundException('Item not found');
    }
    if (item.id && existingIds.includes(item.id)) {
      idDiff.toUpdate.push({ ...item, id: item.id });
    }
  }

  for (const id of existingIds) {
    if (!items.some((item) => item.id === id)) {
      idDiff.toDeleteIds.push(id);
    }
  }
  return idDiff;
}
