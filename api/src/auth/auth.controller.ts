import {
  AuthenticationGuard,
  CurrentUser,
  PasswordHasher,
  SignInService,
} from '@nestjs/authentication';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { RegisterDto, SignInDto } from './dto/credentials.dto.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly signInService: SignInService,
    private readonly configService: ConfigService,
  ) {}

  /** 註冊並直接登入。ALLOW_SIGN_UP 不是 'true' 時回 403 */
  @Post('register')
  @ApiForbiddenResponse({ description: '目前不開放註冊' })
  @ApiConflictResponse({ description: '這個 email 已經註冊過' })
  async register(@Body() dto: RegisterDto): Promise<User> {
    // 環境變數都是字串，只有剛好是 'true' 才開放，沒設定或打錯都當成關閉
    if (this.configService.get('ALLOW_SIGN_UP') !== 'true') {
      throw new ForbiddenException('Sign-up is closed');
    }
    const passwordHash = await this.passwordHasher.hash(dto.password);
    const user = await this.usersService.create(dto.email, passwordHash);
    await this.signInService.signIn(String(user.id));
    return user;
  }

  /** 登入，成功時設定 session cookie */
  @Post('sign-in')
  @HttpCode(200)
  @ApiOkResponse({ description: '登入成功，回傳使用者' })
  @ApiUnauthorizedResponse({ description: '信箱或密碼錯誤' })
  async signIn(@Body() dto: SignInDto): Promise<User> {
    const found = await this.usersService.findCredentials(dto.email);
    const valid = await this.passwordHasher.verify(
      dto.password,
      found?.passwordHash,
    );
    if (!found || !valid) {
      throw new UnauthorizedException('Invalid email or password');
    }
    await this.signInService.signIn(String(found.user.id));
    return found.user;
  }

  /** 登出：刪掉這個瀏覽器的 session */
  @Post('sign-out')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '已登出' })
  @ApiUnauthorizedResponse({ description: '沒有登入' })
  async signOut(): Promise<void> {
    const signedOut = await this.signInService.signOut();
    if (!signedOut) {
      throw new UnauthorizedException('Not signed in');
    }
  }

  /** 目前登入的使用者 */
  // 第 3 步改成全部的 API 都要登入之前，先只在這裡檢查
  @UseGuards(AuthenticationGuard)
  @Get('me')
  @ApiOkResponse({ description: '目前登入的使用者' })
  @ApiUnauthorizedResponse({ description: '沒有登入' })
  me(@CurrentUser() user: User): User {
    return user;
  }
}
