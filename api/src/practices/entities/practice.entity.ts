import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Meaning, Word } from '../../words/entities/word.entity.js';
import type { ErrorType } from '../error-types.js';

export enum PracticeStatus {
  Pending = 'pending',
  Reviewed = 'reviewed',
}

export enum ReviewedBy {
  Ai = 'ai',
  Manual = 'manual',
}

@Entity('practices')
export class Practice {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @ManyToOne(() => Word)
  @JoinColumn({ name: 'word_id' })
  word: Word;

  /** 練哪個意思，沒指定是 null */
  @ManyToOne(() => Meaning, { nullable: true })
  @JoinColumn({ name: 'meaning_id' })
  meaning: Meaning | null;

  @Column({ type: 'text' })
  sentence: string;

  @Column({ type: 'varchar', default: PracticeStatus.Pending })
  status: PracticeStatus;

  @Column({ name: 'reviewed_by', type: 'varchar', nullable: true })
  reviewedBy: ReviewedBy | null;

  @Column({ name: 'corrected_sentence', type: 'text', nullable: true })
  correctedSentence: string | null;

  @Column({ name: 'natural_sentence', type: 'text', nullable: true })
  naturalSentence: string | null;

  /** 為什麼更自然的說法比較自然。有它就一定有 naturalSentence */
  @Column({ name: 'natural_explanation', type: 'text', nullable: true })
  naturalExplanation: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;

  @Column({
    name: 'reviewed_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  reviewedAt: Date | null;

  @OneToMany(() => PracticeError, (error) => error.practice)
  errors: PracticeError[];
}

@Entity('practice_errors')
export class PracticeError {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @ManyToOne(() => Practice, (practice) => practice.errors)
  @JoinColumn({ name: 'practice_id' })
  practice: Practice;

  @Column({ type: 'text' })
  original: string;

  @Column({ type: 'text' })
  correction: string;

  /** 台灣繁體中文，一點一行。自己填批改時可以不寫 */
  @Column({ type: 'text', nullable: true })
  explanation: string | null;

  /** 見 practices/error-types.ts */
  @Column({ name: 'error_type', type: 'varchar' })
  errorType: ErrorType;

  /** AI 給的類型不在清單裡時（errorType 是 other），AI 原本寫的 */
  @Column({ name: 'ai_error_type', type: 'varchar', nullable: true })
  aiErrorType: string | null;
}
