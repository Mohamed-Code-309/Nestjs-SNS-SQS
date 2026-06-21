import { Logger } from '@nestjs/common';
import { Message } from '@aws-sdk/client-sqs';
import { SqsService } from '../messaging/sqs.service';
import { IdempotencyService } from '../messaging/idempotency.service';
import { SqsMessage } from './interfaces/sqs-message.interface';
import { NonRetryableError } from './non-retryable.error';

export abstract class BaseConsumer {
  protected abstract readonly logger: Logger;
  protected abstract readonly sqsService: SqsService;
  protected abstract readonly idempotencyService: IdempotencyService;

  abstract handle(message: SqsMessage): Promise<void>;

  async process(raw: Message, queueUrl: string): Promise<void> {
    const parsed = this.parseBody(raw.Body);
    if (!parsed) {
      await this.sqsService.deleteMessage(queueUrl, raw.ReceiptHandle!);
      return;
    }

    // Scoped per queue: the same eventId legitimately arrives once on each of the
    // orders/inventory/notifications queues via SNS fan-out, so dedup must not be global.
    const dedupKey = `${this.queueName(queueUrl)}:${parsed.eventId}`;

    const isNew = await this.idempotencyService.markIfNew(dedupKey);
    if (!isNew) {
      this.logger.warn(`DUPLICATE ${parsed.eventType} [${parsed.eventId}] — skipping, already processed`);
      await this.sqsService.deleteMessage(queueUrl, raw.ReceiptHandle!);
      return;
    }

    try {
      await this.handle(parsed);
      await this.sqsService.deleteMessage(queueUrl, raw.ReceiptHandle!);
      this.logger.log(`ACK ${parsed.eventType} [${parsed.eventId}]`);
    } catch (err) {
      if (err instanceof NonRetryableError) {
        this.logger.warn(`DISCARDED ${parsed.eventType} [${parsed.eventId}]: ${err.message}`);
        await this.sqsService.deleteMessage(queueUrl, raw.ReceiptHandle!);
      } else {
        const receiveCount = Number(raw.Attributes?.ApproximateReceiveCount ?? '1');
        this.logger.error(
          `NACK ${parsed.eventType} [${parsed.eventId}] attempt ${receiveCount}`,
          err,
        );
        await this.idempotencyService.release(dedupKey);
        await this.sqsService.nackMessage(queueUrl, raw.ReceiptHandle!, receiveCount);
      }
    }
  }

  // SQS queue URLs always end in /<queue-name> — use that as a short, env-independent key segment
  private queueName(queueUrl: string): string {
    return queueUrl.split('/').pop() ?? queueUrl;
  }

  private parseBody(body: string | undefined): SqsMessage | null {
    try {
      // SNS wraps the message in an envelope — extract the inner Message field
      const outer = JSON.parse(body ?? '');
      const inner = typeof outer.Message === 'string' ? JSON.parse(outer.Message) : outer;
      return inner as SqsMessage;
    } catch {
      this.logger.error('Failed to parse SQS message body');
      return null;
    }
  }
}
