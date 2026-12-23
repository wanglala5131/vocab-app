import { DurableObject } from 'cloudflare:workers';

/** NestJS 在 Container 裡聽的 port */
const PORT = 3000;
/** 這麼久沒有請求，Container 就睡著（睡著時不計費） */
const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;
/** 叫醒後最多等 NestJS 多久 */
const STARTUP_TIMEOUT_MS = 60 * 1000;

/** 用 wrangler secret put 設定的機密 */
interface Secrets {
  DATABASE_HOST: string;
  DATABASE_USERNAME: string;
  DATABASE_NAME: string;
  DATABASE_PASSWORD: string;
  GOOGLE_GENERATIVE_AI_API_KEY: string;
}

/** 啟動 Container 時傳給 NestJS 的環境變數（vars 寫在 wrangler.jsonc，機密另外設定） */
function containerEnv(env: Env & Secrets): Record<string, string> {
  return {
    DATABASE_HOST: env.DATABASE_HOST,
    DATABASE_PORT: env.DATABASE_PORT,
    DATABASE_USERNAME: env.DATABASE_USERNAME,
    DATABASE_NAME: env.DATABASE_NAME,
    DATABASE_PASSWORD: env.DATABASE_PASSWORD,
    DATABASE_SSL: env.DATABASE_SSL,
    GOOGLE_GENERATIVE_AI_API_KEY: env.GOOGLE_GENERATIVE_AI_API_KEY,
    ALLOW_SIGN_UP: env.ALLOW_SIGN_UP,
    DEMO_TEMPLATE_EMAIL: env.DEMO_TEMPLATE_EMAIL,
  };
}

/** 管理跑 NestJS 的 Container：沒在跑就叫醒，等它準備好再把請求轉過去 */
export class ApiContainer extends DurableObject<Env & Secrets> {
  /** 正在啟動時，同時進來的請求等同一個 Promise，不會啟動兩次 */
  private starting: Promise<void> | null = null;

  constructor(ctx: DurableObjectState, env: Env & Secrets) {
    super(ctx, env);
    // Durable Object 重新啟動後（例如部署），計時要重新設定
    const container = ctx.container;
    if (container?.running) {
      void ctx.blockConcurrencyWhile(() =>
        container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS),
      );
    }
  }

  override async fetch(request: Request): Promise<Response> {
    const container = this.ctx.container!;
    if (!container.running) {
      this.starting ??= this.start(container).finally(() => {
        this.starting = null;
      });
    }
    try {
      await this.starting;
    } catch (error) {
      console.error('Container failed to start', error);
      return new Response('Service is starting, please try again.', {
        status: 503,
      });
    }

    // 轉給 Container 時網址的主機名稱用不到，路徑和 query 照原本的
    const url = new URL(request.url);
    url.protocol = 'http:';
    url.host = 'container';
    const forwarded = new Request(url, request);
    forwarded.headers.delete('host');
    const clientIp = request.headers.get('cf-connecting-ip');
    if (clientIp) {
      forwarded.headers.set('x-forwarded-for', clientIp);
    }
    return container.getTcpPort(PORT).fetch(forwarded);
  }

  private async start(container: Container): Promise<void> {
    const startedAt = Date.now();
    console.log('Container starting');
    container.start({
      image: container.images.base,
      // 1/4 vCPU、1 GiB 記憶體。lite（1/16 vCPU）跑 scrypt 和 NestJS 啟動太慢
      instance: 'basic',
      env: containerEnv(this.env),
      // 預設不能連外網，要連 Neon 和 Gemini
      enableInternet: true,
    });
    // 不要用 container.monitor()：它會讓 Durable Object 最多 15 分鐘不能休息，睡著的計時就不會開始
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    await this.waitUntilHealthy(container);
    console.log(`Container ready in ${Date.now() - startedAt} ms`);
  }

  /** 每 0.3 秒問一次 /api/health，回 200 就代表 NestJS 準備好了 */
  private async waitUntilHealthy(container: Container): Promise<void> {
    const port = container.getTcpPort(PORT);
    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    while (Date.now() < deadline) {
      try {
        const res = await port.fetch('http://container/api/health', {
          signal: AbortSignal.timeout(1000),
        });
        if (res.ok) {
          return;
        }
      } catch {
        // NestJS 還沒開始聽 port，繼續等
      }
      await scheduler.wait(300);
    }
    throw new Error(`NestJS was not healthy after ${STARTUP_TIMEOUT_MS} ms`);
  }
}

/** API 回應的安全 header（前端檔案的在 web/public/_headers） */
function withSecurityHeaders(response: Response): Response {
  const secured = new Response(response.body, response);
  secured.headers.set('strict-transport-security', 'max-age=31536000');
  secured.headers.set('x-content-type-options', 'nosniff');
  secured.headers.set('x-robots-tag', 'noindex');
  // 不用告訴別人後端用什麼框架
  secured.headers.delete('x-powered-by');
  return secured;
}

export default {
  // 只有 /api/* 會進來，其他路徑直接回前端的檔案（見 wrangler.jsonc 的 assets）
  async fetch(request, env) {
    // 同一個 IP 太常登入、註冊、試用就擋掉，不叫醒 Container
    // 轉小寫：NestJS 的路徑不分大小寫，/api/auth/Sign-In 也會到同一個 API
    const path = new URL(request.url).pathname.toLowerCase();
    if (request.method === 'POST' && path.startsWith('/api/auth/')) {
      const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
      const { success } = await env.AUTH_RATE_LIMITER.limit({ key: ip });
      if (!success) {
        return Response.json(
          { statusCode: 429, message: 'Too many requests, try again later' },
          { status: 429 },
        );
      }
    }
    // 只有一個後端，永遠交給叫 "main" 的那個 Durable Object
    return withSecurityHeaders(await env.API.getByName('main').fetch(request));
  },
} satisfies ExportedHandler<Env>;
