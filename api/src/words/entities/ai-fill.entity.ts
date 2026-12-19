import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

import type { AiFillResult } from '../ai-fill.schema.js';
import { WordLanguage, WordType } from './word.entity.js';

/** AI 補字的快取，所有人共用 */
@Entity('ai_fills')
export class AiFill {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @Column({ type: 'varchar' })
  word: string;

  @Column({ type: 'varchar' })
  language: WordLanguage;

  @Column({ type: 'varchar' })
  type: WordType;

  @Column({ type: 'jsonb' })
  result: AiFillResult;

  @Column({ type: 'int' })
  version: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;
}
