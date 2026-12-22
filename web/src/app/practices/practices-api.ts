import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth';
import { Language } from '../words/word.model';
import { CreatePracticeRequest, ErrorStat, Practice, ReviewRequest } from './practice.model';

/** 呼叫後端練習相關的 API */
@Injectable({ providedIn: 'root' })
export class PracticesApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = `${environment.apiUrl}/practices`;

  /** 新的在前面 */
  getWordPractices(wordId: number): Observable<Practice[]> {
    return this.http.get<Practice[]>(`${environment.apiUrl}/words/${wordId}/practices`);
  }

  createPractice(body: CreatePracticeRequest): Observable<Practice> {
    return this.http.post<Practice>(this.baseUrl, body);
  }

  /** 改句子。句子有變，批改會被清掉、回到 pending */
  updatePractice(id: number, sentence: string): Observable<Practice> {
    return this.http.patch<Practice>(`${this.baseUrl}/${id}`, { sentence });
  }

  /** 請 AI 批改，取代舊的批改。失敗時練習不變，回 429／502／503 */
  aiReview(id: number): Observable<Practice> {
    return this.http
      .post<Practice>(`${this.baseUrl}/${id}/ai-review`, {})
      .pipe(tap(() => void this.auth.refreshAiUsage()));
  }

  /** 自己填批改，取代舊的批改 */
  review(id: number, body: ReviewRequest): Observable<Practice> {
    return this.http.put<Practice>(`${this.baseUrl}/${id}/review`, body);
  }

  deletePractice(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** 最近 days 天寫的句子裡，每種錯誤犯了幾次，多的在前面 */
  getErrorStats(language: Language, days: number): Observable<ErrorStat[]> {
    const params = new HttpParams().set('language', language).set('days', days);
    return this.http.get<ErrorStat[]>(`${this.baseUrl}/error-stats`, { params });
  }
}
