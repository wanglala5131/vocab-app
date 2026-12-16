import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { CreateWordRequest, Language, RandomWord, Word, WordDetail } from './word.model';

/** 呼叫後端 /words 的 API。只負責送請求、回傳 Observable，不存資料 */
@Injectable({ providedIn: 'root' })
export class WordsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/words`;

  /** 不帶語言就列出全部 */
  getWords(language?: Language): Observable<Word[]> {
    const params = language ? new HttpParams().set('language', language) : undefined;
    return this.http.get<Word[]>(this.baseUrl, { params });
  }

  /** 不帶 count 時由後端決定（預設 5） */
  getRandomWords(language: Language, count?: number): Observable<RandomWord[]> {
    let params = new HttpParams().set('language', language);
    if (count !== undefined) {
      params = params.set('count', count);
    }
    return this.http.get<RandomWord[]>(`${this.baseUrl}/random`, { params });
  }

  getWord(id: number): Observable<WordDetail> {
    return this.http.get<WordDetail>(`${this.baseUrl}/${id}`);
  }

  createWord(body: CreateWordRequest): Observable<WordDetail> {
    return this.http.post<WordDetail>(this.baseUrl, body);
  }
}
