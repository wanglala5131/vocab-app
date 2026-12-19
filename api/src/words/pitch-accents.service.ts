import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { JaPitchAccent } from './entities/ja-pitch-accent.entity.js';

/** 查日文重音參考資料（Kanjium）。AI 補字和查看單字都會用到 */
@Injectable()
export class PitchAccentsService {
  constructor(
    @InjectRepository(JaPitchAccent)
    private jaPitchAccentRepository: Repository<JaPitchAccent>,
  ) {}

  /** 用單字＋讀音查重音，查不到回傳 null */
  async findPitchAccent(word: string, reading: string) {
    const searchReading = word === reading ? '' : reading;
    const pitchAccent = await this.jaPitchAccentRepository.findOne({
      where: { word, reading: searchReading },
    });
    return pitchAccent?.accent ?? null;
  }
}
