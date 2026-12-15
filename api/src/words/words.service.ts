import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, Repository } from 'typeorm';

import { CURRENT_USER_ID } from '../common/constants.js';
import { isUniqueViolation } from '../common/database-errors.js';
import { MeaningsService } from '../meanings/meanings.service.js';
import { CreateWordDto } from './dto/create-word.dto.js';
import { UpdateWordDto } from './dto/update-word.dto.js';
import { Link, Word, WordLanguage } from './entities/word.entity.js';

@Injectable()
export class WordsService {
  constructor(
    @InjectRepository(Word)
    private wordRepository: Repository<Word>,
    private dataSource: DataSource,
    private meaningsService: MeaningsService,
  ) {}

  async getWords(language?: WordLanguage): Promise<Word[]> {
    const lang = language ? { language } : {};
    return await this.wordRepository.find({
      where: { userId: CURRENT_USER_ID, ...lang },
    });
  }
  async createWord(word: CreateWordDto): Promise<Word> {
    try {
      const id = await this.dataSource.transaction(async (manager) => {
        const { meanings = [], links = [], ...wordFields } = word;
        const savedWord = await manager.save(Word, {
          ...wordFields,
          userId: CURRENT_USER_ID,
        });

        for (const meaning of meanings) {
          await this.meaningsService.addMeaning(manager, meaning, savedWord);
        }

        for (const link of links) {
          await manager.save(Link, { ...link, word: savedWord });
        }
        return savedWord.id;
      });

      return await this.getWord(id);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This word already exists');
      } else {
        throw error;
      }
    }
  }
  async getWord(id: number): Promise<Word> {
    const data = await this.wordRepository.findOne({
      where: { id, userId: CURRENT_USER_ID },
      relations: {
        meanings: {
          examples: true,
        },
        links: true,
      },
      order: {
        meanings: {
          isPinned: 'DESC',
          createdAt: 'ASC',
          id: 'ASC',
          examples: { createdAt: 'ASC', id: 'ASC' },
        },
        links: { createdAt: 'ASC', id: 'ASC' },
      },
    });
    if (!data) {
      throw new NotFoundException('Word not found');
    }
    return data;
  }
  async updateWord(id: number, wordFields: UpdateWordDto): Promise<Word> {
    await this.getWord(id);

    // Fields that were not sent can still be keys with the value undefined.
    const hasValues = Object.values(wordFields).some(
      (value) => value !== undefined,
    );
    if (hasValues) {
      try {
        await this.wordRepository.update(
          { id, userId: CURRENT_USER_ID },
          wordFields,
        );
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictException('This word already exists');
        } else {
          throw error;
        }
      }
    }
    return await this.getWord(id);
  }
  async deleteWord(id: number) {
    await this.getWord(id);
    await this.wordRepository.delete({ id, userId: CURRENT_USER_ID });
    return;
  }
  async getRandomWords(language: WordLanguage, count: number): Promise<Word[]> {
    return await this.wordRepository
      .createQueryBuilder('words')
      .where('words.userId = :userId', {
        userId: CURRENT_USER_ID,
      })
      .andWhere('words.language = :language', { language })
      .orderBy('RANDOM()')
      .limit(count)
      .getMany();
  }
}
