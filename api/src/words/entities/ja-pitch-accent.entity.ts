import { Column, Entity, PrimaryColumn } from 'typeorm';

/** 日文重音參考資料（Kanjium），所有人共用、只讀。出處見 db/ja_pitch_accents.sql */
@Entity('ja_pitch_accents')
export class JaPitchAccent {
  @PrimaryColumn({ type: 'text' })
  word: string;

  /** 只有假名的字是空字串 */
  @PrimaryColumn({ type: 'text' })
  reading: string;

  /** 原樣保留，可能有好幾個，例如 0,2 */

  @Column({ type: 'text' })
  accent: string;
}
