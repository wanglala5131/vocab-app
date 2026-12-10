import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, EntityManager, Repository } from 'typeorm';

import { CURRENT_USER_ID } from '../common/constants.js';
import { Example, Meaning, Word } from '../words/entities/word.entity.js';
import { CreateMeaningDto } from './dto/create-meaning.dto.js';
import { UpdateMeaningDto } from './dto/update-meaning.dto.js';

@Injectable()
export class MeaningsService {
  constructor(
    @InjectRepository(Meaning)
    private meaningRepository: Repository<Meaning>,
    @InjectRepository(Word)
    private wordRepository: Repository<Word>,
    private dataSource: DataSource,
  ) {}

  async deleteMeaning(id: number) {
    await this.getOwnMeaning(id);
    await this.meaningRepository.delete({ id });
    return;
  }

  async getWord(id: number): Promise<Word> {
    const word = await this.wordRepository.findOne({
      where: {
        id,
        userId: CURRENT_USER_ID,
      },
    });
    if (!word) {
      throw new NotFoundException('Word not found');
    }
    return word;
  }
  async getOwnMeaning(id: number): Promise<Meaning> {
    const meaning = await this.meaningRepository.findOne({
      where: {
        id,
        word: { userId: CURRENT_USER_ID },
      },
      relations: {
        examples: true,
      },
      order: {
        examples: { createdAt: 'ASC', id: 'ASC' },
      },
    });
    if (!meaning) {
      throw new NotFoundException('Meaning not found');
    }
    return meaning;
  }

  async createMeaning(meaning: CreateMeaningDto, wordId: number) {
    const word = await this.getWord(wordId);

    const id = await this.dataSource.transaction(async (manager) => {
      return await this.addMeaning(manager, { ...meaning }, word);
    });
    return await this.getOwnMeaning(id);
  }

  async addMeaning(
    manager: EntityManager,
    meaning: CreateMeaningDto,
    word: Word,
  ) {
    const { examples = [], ...meaningFields } = meaning;
    const savedMeaning = await manager.save(Meaning, {
      ...meaningFields,
      word,
    });
    for (const example of examples) {
      await manager.save(Example, { ...example, meaning: savedMeaning });
    }
    return savedMeaning.id;
  }

  async updateMeaning(id: number, meaningField: UpdateMeaningDto) {
    const meaning = await this.getOwnMeaning(id);

    const hasExamples = meaning.examples.length > 0;
    if (meaningField.isPinned && !hasExamples) {
      throw new ConflictException(
        'A pinned meaning must have at least one example',
      );
    }

    const keysInMeaning = [];
    for (const [key, value] of Object.entries(meaningField)) {
      if (value !== undefined) {
        keysInMeaning.push(key);
      }
    }
    if (keysInMeaning.length > 0) {
      await this.meaningRepository.update({ id }, meaningField);
    }
    return this.getOwnMeaning(id);
  }
}
