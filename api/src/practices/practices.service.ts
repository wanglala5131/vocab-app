import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { CURRENT_USER_ID } from '../common/constants.js';
import { Meaning, Word } from '../words/entities/word.entity.js';
import { CreatePracticeDto } from './dto/create-practice.dto.js';
import { Practice } from './entities/practice.entity.js';

@Injectable()
export class PracticesService {
  constructor(
    @InjectRepository(Practice)
    private practiceRepository: Repository<Practice>,
    @InjectRepository(Word)
    private wordRepository: Repository<Word>,
    @InjectRepository(Meaning)
    private meaningRepository: Repository<Meaning>,
  ) {}

  async createPractice({ wordId, meaningId, sentence }: CreatePracticeDto) {
    const word = await this.getOwnWord(wordId);

    if (meaningId) {
      const meaning = await this.meaningRepository.findOne({
        where: { id: meaningId, word: { id: wordId } },
      });
      if (!meaning) {
        throw new NotFoundException('Meaning not found');
      }
    }

    const { id } = await this.practiceRepository.save({
      word,
      meaning: meaningId ? { id: meaningId } : null,
      sentence,
    });
    return this.getPractice(id);
  }

  async getWordPractices(wordId: number) {
    await this.getOwnWord(wordId);

    return await this.practiceRepository.find({
      where: { word: { id: wordId } },
      relations: { errors: true, meaning: true },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
        errors: {
          id: 'ASC',
        },
      },
    });
  }

  private async getPractice(id: number): Promise<Practice> {
    const practice = await this.practiceRepository.findOne({
      where: { id, word: { userId: CURRENT_USER_ID } },
      relations: { meaning: true, errors: true },
      order: { errors: { id: 'ASC' } },
    });
    if (!practice) {
      throw new NotFoundException('Practice not found');
    }
    return practice;
  }

  private async getOwnWord(id: number): Promise<Word> {
    const word = await this.wordRepository.findOne({
      where: { id, userId: CURRENT_USER_ID },
    });
    if (!word) {
      throw new NotFoundException('Word not found');
    }
    return word;
  }
}
