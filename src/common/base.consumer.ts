import { Logger } from '@nestjs/common';
import { Message } from '@aws-sdk/client-sqs';
import { SqsService } from '../messaging/sqs.service';
import { SqsMessage } from './interfaces/sqs-message.interface';
import { NonRetryableError } from './non-retryable.error';

export abstract class BaseConsumer {
  protected abstract readonly logger: Logger;
  protected abstract readonly sqsService: SqsService;

  abstract handle(message: SqsMessage): Promise<void>;

  async process(raw: Message, queueUrl: string): Promise<void> {
    const parsed = this.parseBody(raw.Body);
    if (!parsed) {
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
        await this.sqsService.nackMessage(queueUrl, raw.ReceiptHandle!, receiveCount);
      }
    }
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
