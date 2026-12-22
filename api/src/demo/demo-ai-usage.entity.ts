import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { User } from '../users/user.entity.js';

export type DemoAiUsageKind = 'fill' | 'grade';

/** demo user 每用一次 AI 補字或批改記一列 */
@Entity('demo_ai_usages')
export class DemoAiUsage {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  /** user 被刪掉後是 null，紀錄留著算 24 小時的總次數 */
  @Column({ name: 'user_id', type: 'integer', nullable: true })
  userId: number | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ type: 'varchar' })
  kind: DemoAiUsageKind;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
