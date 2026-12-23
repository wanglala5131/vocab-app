import {
  CurrentUser,
  PasswordHasher,
  Public,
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
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { DemoService } from '../demo/demo.service.js';
import { DemoStatusDto } from '../demo/dto/demo-status.dto.js';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { RegisterDto, SignInDto } from './dto/credentials.dto.js';
import { MeDto } from './dto/me.dto.js';
import { SignInLimitService } from './sign-in-limit.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly signInService: SignInService,
    private readonly configService: ConfigService,
    private readonly demoService: DemoService,
    private readonly signInLimitService: SignInLimitService,
  ) {}

  /** 註冊並直接登入。ALLOW_SIGN_UP 不是 'true' 時回 403 */
  @Public()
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
  @Public()
  @Post('sign-in')
  @HttpCode(200)
  @ApiOkResponse({ description: '登入成功，回傳使用者' })
  @ApiUnauthorizedResponse({ description: '信箱或密碼錯誤' })
  @ApiTooManyRequestsResponse({ description: '這個 email 失敗太多次' })
  async signIn(@Body() dto: SignInDto): Promise<User> {
    // 要在檢查密碼之前：被擋的人不能繼續試，也不用花時間算雜湊
    await this.signInLimitService.check(dto.email);
    const found = await this.usersService.findCredentials(dto.email);
    const valid = await this.passwordHasher.verify(
      dto.password,
      found?.passwordHash,
    );
    if (!found || !valid) {
      await this.signInLimitService.recordFailure(dto.email);
      throw new UnauthorizedException('Invalid email or password');
    }
    await this.signInLimitService.clear(dto.email);
    await this.signInService.signIn(String(found.user.id));
    return found.user;
  }

  /** 登入頁用：目前幾個人在試用，滿了的話最快什麼時候能再試 */
  @Public()
  @Get('demo/status')
  @ApiOkResponse({ type: DemoStatusDto })
  async demoStatus(): Promise<DemoStatusDto> {
    return await this.demoService.getStatus();
  }

  /** 直接試用：建一個 2 小時後過期的 demo user，複製範例資料，並直接登入 */
  @Public()
  @Post('demo')
  @ApiCreatedResponse({ description: '已建立 demo user 並登入，回傳使用者' })
  @ApiForbiddenResponse({ description: '沒有設定範本帳號，目前不開放試用' })
  @ApiTooManyRequestsResponse({ description: '試用人數已滿' })
  async createDemo(): Promise<User> {
    const user = await this.demoService.createDemoUser();
    await this.signInService.signIn(String(user.id));
    return user;
  }

  /** 登出：刪掉這個瀏覽器的 session；demo user 連帳號和資料一起刪掉 */
  @Post('sign-out')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '已登出' })
  @ApiUnauthorizedResponse({ description: '沒有登入' })
  async signOut(@CurrentUser() user: User): Promise<void> {
    const signedOut = await this.signInService.signOut();
    if (!signedOut) {
      throw new UnauthorizedException('Not signed in');
    }
    if (user.demoExpiresAt) {
      await this.demoService.deleteDemoUser(user.id);
    }
  }

  /** 目前登入的使用者 */
  @Get('me')
  @ApiOkResponse({ type: MeDto, description: '目前登入的使用者' })
  @ApiUnauthorizedResponse({ description: '沒有登入' })
  async me(@CurrentUser() user: User): Promise<MeDto> {
    const aiUsage = user.demoExpiresAt
      ? await this.demoService.getAiUsage(user.id)
      : null;
    return {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
      demoExpiresAt: user.demoExpiresAt,
      aiUsage,
    };
  }
}
