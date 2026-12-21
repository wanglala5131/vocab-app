import { AuthenticationContext } from '@nestjs/authentication';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { CreateExampleDto } from '../meanings/dto/create-meaning.dto.js';
import { Example, Meaning } from '../words/entities/word.entity.js';
import { UpdateExampleDto } from './dto/update-example.dto.js';

@Injectable()
export class ExamplesService {
  constructor(
    @InjectRepository(Example)
    private exampleRepository: Repository<Example>,
    @InjectRepository(Meaning)
    private meaningRepository: Repository<Meaning>,
    private readonly authenticationContext: AuthenticationContext,
  ) {}

  async getOwnExample(
    id: number,
    options?: { withMeaning?: boolean },
  ): Promise<Example> {
    const example = await this.exampleRepository.findOne({
      where: {
        id,
        meaning: {
          word: { userId: this.authenticationContext.requireUser().id },
        },
      },
      relations: { meaning: options?.withMeaning ?? false },
    });
    if (!example) {
      throw new NotFoundException('Example not found');
    }
    return example;
  }

  async createExample(example: CreateExampleDto, meaningId: number) {
    const meaning = await this.meaningRepository.findOne({
      where: {
        id: meaningId,
        word: { userId: this.authenticationContext.requireUser().id },
      },
    });
    if (!meaning) {
      throw new NotFoundException('Meaning not found');
    }
    const savedExample = await this.exampleRepository.save({
      ...example,
      meaning,
    });
    return await this.getOwnExample(savedExample.id);
  }

  async updateExample(id: number, exampleFields: UpdateExampleDto) {
    await this.getOwnExample(id);

    if (Object.keys(exampleFields).length > 0) {
      await this.exampleRepository.update({ id }, exampleFields);
    }
    return await this.getOwnExample(id);
  }

  async deleteExample(id: number) {
    const example = await this.getOwnExample(id, { withMeaning: true });
    const meaningId = example.meaning.id;
    const meaning = await this.meaningRepository.findOne({
      where: {
        id: meaningId,
        word: { userId: this.authenticationContext.requireUser().id },
      },
      relations: { examples: true },
    });
    if (!meaning) {
      throw new NotFoundException('Meaning not found');
    }
    if (meaning.isPinned && meaning.examples.length <= 1) {
      throw new ConflictException(
        'Cannot delete the last example of a pinned meaning',
      );
    }

    await this.exampleRepository.delete({ id });
  }
}
