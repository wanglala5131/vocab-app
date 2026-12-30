import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';

/** 看字想意思，或聽聲音認字。兩種的熟悉度分開記 */
export type CardMode = 'read' | 'listen';
export type CardRating = 'unknown' | 'fuzzy' | 'known';

export interface CardReview {
  id: number;
  mode: CardMode;
  rating: CardRating;
  /** 幾天後再出現 */
  intervalDays: number;
  reviewedAt: string;
}

@Injectable({ providedIn: 'root' })
export class CardReviewsApi {
  private readonly http = inject(HttpClient);

  create(wordId: number, mode: CardMode, rating: CardRating): Observable<CardReview> {
    return this.http.post<CardReview>(`${environment.apiUrl}/words/${wordId}/card-reviews`, {
      mode,
      rating,
    });
  }

  /** 改評分，後端會重新算間隔 */
  update(id: number, rating: CardRating): Observable<CardReview> {
    return this.http.patch<CardReview>(`${environment.apiUrl}/card-reviews/${id}`, { rating });
  }
}
