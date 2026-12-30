import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Word } from '../words/entities/word.entity.js';

/** 看字想意思，或聽聲音認字。兩種的熟悉度分開記 */
export enum CardMode {
  Read = 'read',
  Listen = 'listen',
}

export enum CardRating {
  Unknown = 'unknown',
  Fuzzy = 'fuzzy',
  Known = 'known',
}

/** 單字卡的一次評分。一個字在某個模式目前的狀態，就是它最近的一筆 */
@Entity('card_reviews')
export class CardReview {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @ManyToOne(() => Word)
  @JoinColumn({ name: 'word_id' })
  word: Word;

  @Column({ type: 'varchar' })
  mode: CardMode;

  @Column({ type: 'varchar' })
  rating: CardRating;

  /** 幾天後再出現 */
  @Column({ name: 'interval_days', type: 'integer' })
  intervalDays: number;

  @CreateDateColumn({ name: 'reviewed_at', type: 'timestamptz' })
  reviewedAt: Date;
}
