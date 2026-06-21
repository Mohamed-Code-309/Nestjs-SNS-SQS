import {
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24h — comfortably covers SQS/SNS redelivery windows

@Injectable()
export class IdempotencyService implements OnApplicationShutdown {
  private readonly logger = new Logger(IdempotencyService.name);
  private readonly client: Redis;

  constructor(private readonly config: ConfigService) {
    this.client = new Redis({
      host: this.config.getOrThrow<string>('REDIS_HOST'),
      port: this.config.getOrThrow<number>('REDIS_PORT'),
    });
  }

  // Atomically claims `eventId`. Returns true the first time it's seen, false on any
  // redelivery/duplicate within the TTL window — relies on SET NX being a single Redis
  // NX: set the key only if it does not exist
  // operation so concurrent consumers can't both win the race.
  async markIfNew(eventId: string, ttlSeconds = DEFAULT_TTL_SECONDS): Promise<boolean> {
    const result = await this.client.set(`idem:${eventId}`, '1', 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }

  // Releases the claim so a retryable failure doesn't permanently block redelivery —
  // only successful processing should stay deduped for the full TTL.
  async release(eventId: string): Promise<void> {
    await this.client.del(`idem:${eventId}`);
  }

  onApplicationShutdown(): void {
    this.client.disconnect();
  }
}
