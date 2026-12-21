import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @Column({ type: 'varchar' })
  email: string;

  /**
   * 一般查詢不會帶出來，避免不小心出現在回應或 log 裡；
   * 所以大部分時候是 undefined，只有 select 指定時才有值
   */
  @Column({ name: 'password_hash', type: 'varchar', select: false })
  passwordHash?: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
