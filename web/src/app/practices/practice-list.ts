import { Practice } from './practice.model';

/** 清單裡換掉同一句練習（批改後）。回傳新的陣列，signal 才知道變了 */
export function replacePractice(list: readonly Practice[], practice: Practice): Practice[] {
  return list.map((item) => (item.id === practice.id ? practice : item));
}

export function removePractice(list: readonly Practice[], id: number): Practice[] {
  return list.filter((item) => item.id !== id);
}
