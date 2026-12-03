import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  public readonly client: Redis;
  constructor() {
    this.client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: 3 });
  }
  async acquireLock(key: string, ttlMs: number): Promise<boolean> {
    const res = await this.client.set(`lock:${key}`, '1', 'PX', ttlMs, 'NX');
    return res === 'OK';
  }
  async releaseLock(key: string): Promise<void> { await this.client.del(`lock:${key}`); }
  async onModuleDestroy() { await this.client.quit(); }
}
