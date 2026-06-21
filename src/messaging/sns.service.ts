import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { EventType } from './event-types.enum';
import { SqsMessage } from '../common/interfaces/sqs-message.interface';

@Injectable()
export class SnsService {
  private readonly logger = new Logger(SnsService.name);
  private readonly client: SNSClient;
  private readonly topicArn: string;

  constructor(private readonly config: ConfigService) {
    this.client = new SNSClient({
      region: this.config.getOrThrow<string>('AWS_REGION'),
      credentials: {
        accessKeyId: this.config.getOrThrow<string>('AWS_ACCESS_KEY_ID'),
        secretAccessKey: this.config.getOrThrow<string>('AWS_SECRET_ACCESS_KEY'),
      },
    });
    this.topicArn = this.config.getOrThrow<string>('SNS_TOPIC_ARN');
  }

  async publish<T>(eventType: EventType, payload: T, eventId?: string): Promise<string> {
    const envelope: SqsMessage<T> = {
      eventId: eventId ?? crypto.randomUUID(),
      eventType,
      timestamp: new Date().toISOString(),
      payload
    };

    const result = await this.client.send(
      new PublishCommand({
        TopicArn: this.topicArn,
        Message: JSON.stringify(envelope),
        MessageAttributes: {
          eventType: {
            DataType: 'String',
            StringValue: eventType,
          },
        },
      }),
    );
    this.logger.log(`Published ${eventType} → SNS MessageId: ${result.MessageId}`);
    return result.MessageId!;
  }
}
