/**
 * 一次性指令：設定某個使用者的 email 和密碼。
 * 用法：yarn set-password（用 .env 的資料庫），在終端機輸入，密碼不會顯示也不會留在指令紀錄裡。
 * 設定完會刪掉這個使用者所有的 session（等於登出所有裝置）。
 */
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

import { PasswordHasher } from '@nestjs/authentication';
import { NestFactory } from '@nestjs/core';

import { DataSource } from 'typeorm';

import { AppModule } from '../app.module.js';
import { Session } from '../auth/session.entity.js';
import { User } from '../users/user.entity.js';

/** 問一個問題，輸入的字會顯示 */
async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer;
}

/** 問密碼：自己讀鍵盤，輸入的字不顯示 */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(new Error('Run this in a terminal'));
      return;
    }
    stdout.write(question);
    // raw mode：每按一個鍵就收到，終端機也不會自己把字印出來
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let input = '';
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish();
          resolve(input);
          return;
        }
        if (char === '\u0003') {
          // Ctrl+C
          finish();
          reject(new Error('Cancelled'));
          return;
        }
        if (char === '\u007f' || char === '\b') {
          input = input.slice(0, -1);
        } else {
          input += char;
        }
      }
    };
    const finish = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const dataSource = app.get(DataSource);
    const passwordHasher = app.get(PasswordHasher);

    const id = Number((await ask('User id (Enter = 5): ')) || '5');
    const user = await dataSource.getRepository(User).findOneBy({ id });
    if (!user) {
      throw new Error(`User ${id} not found`);
    }

    const emailInput = await ask(`Email (Enter = keep ${user.email}): `);
    const email = (emailInput || user.email).trim().toLowerCase();

    const password = await askHidden('New password (8–128 characters): ');
    if (password.length < 8 || password.length > 128) {
      throw new Error('Password must be 8–128 characters');
    }
    if ((await askHidden('Repeat the password: ')) !== password) {
      throw new Error('Passwords do not match');
    }

    const passwordHash = await passwordHasher.hash(password);
    await dataSource.transaction(async (manager) => {
      await manager.update(User, { id }, { email, passwordHash });
      await manager.delete(Session, { userId: id });
    });
    console.log(`Updated user ${id} (${email}). Signed out everywhere.`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
