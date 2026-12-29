import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';

import type { PartOfSpeech } from '../../meanings/part-of-speech.js';

export enum WordLanguage {
  En = 'en',
  Ja = 'ja',
}

export enum WordType {
  Word = 'word',
  Phrase = 'phrase',
  Grammar = 'grammar',
}

export enum JlptLevel {
  N1 = 'N1',
  N2 = 'N2',
  N3 = 'N3',
  N4 = 'N4',
  N5 = 'N5',
}

@Entity('words')
export class Word {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @Column({ type: 'varchar' })
  word: string;

  @Column({ type: 'varchar' })
  language: WordLanguage;

  @Column({ type: 'varchar', default: WordType.Word })
  type: WordType;

  @Column({ type: 'varchar', nullable: true })
  phonetic: string | null;

  @Column({ type: 'varchar', nullable: true })
  reading: string | null;

  @Column({ name: 'pitch_accent', type: 'text', nullable: true })
  pitchAccent: string | null;

  @Column({
    name: 'jlpt_level',
    type: 'varchar',
    nullable: true,
  })
  jlptLevel: JlptLevel | null;

  @Column({ type: 'varchar', nullable: true })
  conjugation: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;

  @Column({ name: 'user_id', type: 'integer' })
  userId: number;

  /** 已學會的字不會被單字卡抽到 */
  @Column({ name: 'is_learned', type: 'boolean', default: false })
  isLearned: boolean;

  @OneToMany(() => Link, (link) => link.word)
  links: Link[];

  @OneToMany(() => Meaning, (meaning) => meaning.word)
  meanings: Meaning[];
}

@Entity('meanings')
export class Meaning {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @ManyToOne(() => Word, (word) => word.meanings)
  @JoinColumn({ name: 'word_id' })
  word: Word;

  /** 見 meanings/part-of-speech.ts */
  @Column({ name: 'part_of_speech', type: 'varchar', nullable: true })
  partOfSpeech: PartOfSpeech | null;

  @Column({ type: 'text' })
  definition: string;

  @Column({ type: 'varchar', nullable: true })
  translation: string | null;

  @Column({ type: 'varchar', nullable: true })
  synonyms: string | null;

  @Column({ type: 'varchar', nullable: true })
  antonyms: string | null;

  @Column({ type: 'text', nullable: true })
  collocations: string | null;

  /**
   * 意思的向量（pgvector，768 維），還沒算或算失敗是 null。
   * select: false：平常查詢不帶，不讓 768 個數字跟著單字一起回傳
   */
  @Column({ type: 'vector', length: 768, nullable: true, select: false })
  embedding: number[] | null;

  @Column({ name: 'is_pinned', type: 'boolean' })
  isPinned: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;

  @OneToMany(() => Example, (example) => example.meaning)
  examples: Example[];
}

@Entity('examples')
export class Example {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @ManyToOne(() => Meaning, (meaning) => meaning.examples)
  @JoinColumn({ name: 'meaning_id' })
  meaning: Meaning;

  @Column({ type: 'text' })
  sentence: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;
}

@Entity('links')
export class Link {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @ManyToOne(() => Word, (word) => word.links)
  @JoinColumn({ name: 'word_id' })
  word: Word;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  url: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;
}
