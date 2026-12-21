import { AuthenticationContext } from '@nestjs/authentication';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { CreateLinkDto } from '../words/dto/create-word.dto.js';
import { Link, Word } from '../words/entities/word.entity.js';

@Injectable()
export class LinksService {
  constructor(
    @InjectRepository(Link)
    private linkRepository: Repository<Link>,
    @InjectRepository(Word)
    private wordRepository: Repository<Word>,
    private readonly authenticationContext: AuthenticationContext,
  ) {}

  async getOwnWord(id: number): Promise<Word> {
    const word = await this.wordRepository.findOne({
      where: { id, userId: this.authenticationContext.requireUser().id },
    });
    if (!word) {
      throw new NotFoundException('Word not found');
    }
    return word;
  }

  async getOwnLink(id: number): Promise<Link> {
    const link = await this.linkRepository.findOne({
      where: {
        id,
        word: { userId: this.authenticationContext.requireUser().id },
      },
    });
    if (!link) {
      throw new NotFoundException('Link not found');
    }
    return link;
  }

  async createLink(link: CreateLinkDto, wordId: number) {
    const word = await this.getOwnWord(wordId);
    const savedLink = await this.linkRepository.save({ ...link, word });
    return await this.getOwnLink(savedLink.id);
  }

  async deleteLink(id: number) {
    await this.getOwnLink(id);
    await this.linkRepository.delete({ id });
    return;
  }
}
