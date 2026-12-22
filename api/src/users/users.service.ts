import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { isUniqueViolation } from '../common/database-errors.js';
import { User } from './user.entity.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * 新增使用者，回傳不含 passwordHash 的 User。
   * email 已經用過時丟 409（ConflictException）。
   */
  async create(email: string, passwordHash: string): Promise<User> {
    try {
      const user = await this.userRepository.save({ email, passwordHash });
      return {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
        demoExpiresAt: null,
      };
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Email already registered');
      throw error;
    }
  }

  /** 登入用：找這個 email 的使用者和密碼雜湊，找不到回 null */
  async findCredentials(
    email: string,
  ): Promise<{ user: User; passwordHash: string } | null> {
    const data = await this.userRepository.findOne({
      where: { email },
      select: { passwordHash: true, id: true, email: true, createdAt: true },
    });

    return data
      ? {
          user: {
            id: data.id,
            email: data.email,
            createdAt: data.createdAt,
            demoExpiresAt: data.demoExpiresAt,
          },
          passwordHash: data.passwordHash ?? '',
        }
      : null;
  }

  /** 用 id 找使用者，找不到回 null */
  async findById(id: number): Promise<User | null> {
    return await this.userRepository.findOne({ where: { id } });
  }
}
