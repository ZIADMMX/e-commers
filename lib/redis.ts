import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
  redisPublisher: RedisPublisherClient | undefined;
};

/**
 * العميل الرئيسي للـ Redis للاستعلام وتخزين الكاش (Singleton pattern للـ Next.js HMR)
 */
export const redis =
  globalForRedis.redis ??
  new Redis(REDIS_URL, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 200, 1000);
    },
  });

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redis = redis;
}

redis.on('error', (err) => {
  if (process.env.NODE_ENV !== 'production') {
    console.warn('⚡ [تنبيه اتصال Redis]: فشل الاتصال بخادم الكاش.', err.message);
  }
});

/**
 * عميل البث اللحظي للـ Redis Pub/Sub (Singleton pattern للـ Next.js HMR)
 */
class RedisPublisherClient {
  private client: Redis | null = null;
  private isConnected = false;

  constructor() {
    this.init();
  }

  private init() {
    try {
      this.client = new Redis(REDIS_URL, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy(times) {
          if (times > 3) return null;
          return Math.min(times * 200, 1000);
        },
      });

      this.client.on('connect', () => {
        this.isConnected = true;
      });

      this.client.on('error', () => {
        this.isConnected = false;
        if (process.env.NODE_ENV !== 'production') {
          console.warn(
            '⚡ [تنبيه Redis Publisher]: الخادم غير متاح، سيتم تخطي الأحداث اللحظية آمنياً.'
          );
        }
      });
    } catch {
      this.isConnected = false;
    }
  }

  /**
   * إرسال حدث إلى قناة محددة عبر الـ Pub/Sub
   */
  public async publish(channel: string, message: any): Promise<boolean> {
    if (!this.client || !this.isConnected) return false;

    try {
      const payload = typeof message === 'string' ? message : JSON.stringify(message);
      await this.client.publish(channel, payload);
      return true;
    } catch {
      return false;
    }
  }
}

export const redisPublisher = globalForRedis.redisPublisher ?? new RedisPublisherClient();

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redisPublisher = redisPublisher;
}
