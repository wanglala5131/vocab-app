import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth';
import { CardMode } from '../cards/card-reviews-api';
import {
  AiFillRequest,
  AiFillResponse,
  BackfillResult,
  CreateWordRequest,
  Language,
  Page,
  RandomWord,
  ReplaceWordRequest,
  SearchMode,
  SearchResult,
  Word,
  WordDetail,
  WordType,
} from './word.model';

/** 呼叫後端 /words 的 API。只負責送請求、回傳 Observable，不存資料 */
@Injectable({ providedIn: 'root' })
export class WordsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = `${environment.apiUrl}/words`;

  /** 搜尋單字。text 會分頁；meaning 只回最像的前 10 個，不送 page、pageSize */
  searchWords(options: {
    q: string;
    language: Language;
    mode: SearchMode;
    page?: number;
    pageSize?: number;
  }): Observable<SearchResult> {
    let params = new HttpParams()
      .set('q', options.q)
      .set('language', options.language)
      .set('mode', options.mode);
    if (options.mode === 'text' && options.page !== undefined) {
      params = params.set('page', options.page);
    }
    if (options.mode === 'text' && options.pageSize !== undefined) {
      params = params.set('pageSize', options.pageSize);
    }
    return this.http.get<SearchResult>(`${this.baseUrl}/search`, { params });
  }

  /** 幫還沒有向量的意思算向量，一次最多 100 個 */
  backfillEmbeddings(): Observable<BackfillResult> {
    return this.http.post<BackfillResult>(
      `${environment.apiUrl}/meanings/embeddings/backfill`,
      null,
    );
  }

  /** 新的在前面，分頁。不帶語言、learned 就列出全部；不帶 page、pageSize 由後端決定（1、20） */
  getWords(
    options: { language?: Language; learned?: boolean; page?: number; pageSize?: number } = {},
  ): Observable<Page<Word>> {
    let params = new HttpParams();
    if (options.language) {
      params = params.set('language', options.language);
    }
    if (options.learned !== undefined) {
      params = params.set('learned', options.learned);
    }
    if (options.page !== undefined) {
      params = params.set('page', options.page);
    }
    if (options.pageSize !== undefined) {
      params = params.set('pageSize', options.pageSize);
    }
    return this.http.get<Page<Word>>(this.baseUrl, { params });
  }

  /**
   * 抽字給單字卡：照 mode 的評分，到期的先抽。不帶 count、mode 時由後端決定（5、read）。
   * types 不傳或空陣列＝全部類型；多個類型送成 ?type=word&type=phrase（後端吃這種格式）
   */
  getRandomWords(
    language: Language,
    count?: number,
    types?: readonly WordType[],
    mode?: CardMode,
  ): Observable<RandomWord[]> {
    let params = new HttpParams().set('language', language);
    if (count !== undefined) {
      params = params.set('count', count);
    }
    if (mode !== undefined) {
      params = params.set('mode', mode);
    }
    for (const type of types ?? []) {
      params = params.append('type', type);
    }
    return this.http.get<RandomWord[]>(`${this.baseUrl}/random`, { params });
  }

  getWord(id: number): Observable<WordDetail> {
    return this.http.get<WordDetail>(`${this.baseUrl}/${id}`);
  }

  createWord(body: CreateWordRequest): Observable<WordDetail> {
    return this.http.post<WordDetail>(this.baseUrl, body);
  }

  /** 儲存編輯好的整個單字（整份取代） */
  replaceWord(id: number, body: ReplaceWordRequest): Observable<WordDetail> {
    return this.http.put<WordDetail>(`${this.baseUrl}/${id}`, body);
  }

  /** 標記或取消「已學會」 */
  setLearned(id: number, isLearned: boolean): Observable<WordDetail> {
    return this.http.patch<WordDetail>(`${this.baseUrl}/${id}`, { isLearned });
  }

  /** 意思、例句、連結、練習過的句子會一起刪掉 */
  deleteWord(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** 請 AI 產生建議的內容，不會新增單字。refetch 為 true 時不用快取，重問 AI 並取代快取 */
  aiFill(body: AiFillRequest, refetch = false): Observable<AiFillResponse> {
    const params = refetch ? new HttpParams().set('refetch', true) : undefined;
    return this.http
      .post<AiFillResponse>(`${this.baseUrl}/ai-fill`, body, { params })
      .pipe(tap(() => void this.auth.refreshAiUsage()));
  }
}
