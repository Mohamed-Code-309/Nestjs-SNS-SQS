import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from '@aws-sdk/client-sqs';
import { FailedEvent } from './entities/failed-event.entity';

@Injectable()
export class DeadLetterService {
  private readonly logger = new Logger(DeadLetterService.name);

  constructor(
    @InjectRepository(FailedEvent)
    private readonly failedEventsRepo: Repository<FailedEvent>,
  ) {}

  async capture(sourceQueue: string, raw: Message): Promise<void> {
    const { eventId, eventType } = this.tryParseEnvelope(raw.Body);

    await this.failedEventsRepo.save(
      this.failedEventsRepo.create({
        sourceQueue,
        eventId,
        eventType,
        body: raw.Body ?? '',
        approximateReceiveCount: Number(raw.Attributes?.ApproximateReceiveCount ?? '0'),
      }),
    );

    this.logger.warn(`Captured dead-lettered message from ${sourceQueue} [${eventId ?? 'unknown'}]`);
  }

  private tryParseEnvelope(body: string | undefined): { eventId?: string; eventType?: string } {
    try {
      const outer = JSON.parse(body ?? '');
      const inner = typeof outer.Message === 'string' ? JSON.parse(outer.Message) : outer;
      return { eventId: inner.eventId, eventType: inner.eventType };
    } catch {
      return {};
    }
  }
}
