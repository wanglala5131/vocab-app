import { inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { Language, SearchResult } from '../word.model';
import { WordsApi } from '../words-api';
import { WordQuery } from './word-search';

export interface WordListParams {
  language: Language;
  query: WordQuery;
  /** 只列已學會（true）或還沒學會（false）的，不帶就是全部。搜尋時不篩，全部都找 */
  learned?: boolean;
  /** 從 1 開始 */
  page: number;
  pageSize: number;
}

const EMPTY_RESULT: SearchResult = { items: [], total: 0, missingEmbeddings: null };

/**
 * 單字列表的資料：沒在搜尋就是一般的列表，有在搜尋就打搜尋 API。
 * 兩種都整理成搜尋結果的格式，畫面只要處理一種。要在 injection context 裡呼叫（例如欄位初始值）
 */
export function wordListResource(params: () => WordListParams) {
  const api = inject(WordsApi);
  return rxResource({
    params,
    stream: ({ params: { language, query, learned, page, pageSize } }) =>
      query.q
        ? api.searchWords({ q: query.q, language, mode: query.mode, page, pageSize })
        : api.getWords({ language, learned, page, pageSize }).pipe(
            map((result): SearchResult => ({
              items: result.items.map((word) => ({ word, meaning: null, similarity: null })),
              total: result.total,
              missingEmbeddings: null,
            })),
          ),
    defaultValue: EMPTY_RESULT,
  });
}
