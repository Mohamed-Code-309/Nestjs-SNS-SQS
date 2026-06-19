import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SQSClient,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  ChangeMessageVisibilityCommand,
  Message,
} from '@aws-sdk/client-sqs';
import { BaseConsumer } from '../common/base.consumer';

type QueueName = 'orders' | 'notifications' | 'inventory';

// Caps exponential backoff so a hot-looping failure can't push visibility out for hours
const MAX_BACKOFF_SECONDS = 900;
const BASE_BACKOFF_SECONDS = 2;

@Injectable()
export class SqsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SqsService.name);
  private readonly client: SQSClient;
  private readonly queueUrls: Record<QueueName, string>;
  private readonly dlqUrls: Record<QueueName, string>;
  private readonly consumers: { queueUrl: string; consumer: BaseConsumer }[] = [];
  private running = false;

  constructor(private readonly config: ConfigService) {
    this.client = new SQSClient({
      region: this.config.getOrThrow<string>('AWS_REGION'),
      credentials: {
        accessKeyId: this.config.getOrThrow<string>('AWS_ACCESS_KEY_ID'),
        secretAccessKey: this.config.getOrThrow<string>('AWS_SECRET_ACCESS_KEY'),
      },
    });

    this.queueUrls = {
      orders: this.config.getOrThrow<string>('SQS_ORDERS_QUEUE_URL'),
      notifications: this.config.getOrThrow<string>('SQS_NOTIFICATIONS_URL'),
      inventory: this.config.getOrThrow<string>('SQS_INVENTORY_QUEUE_URL'),
    };

    this.dlqUrls = {
      orders: this.config.getOrThrow<string>('SQS_ORDERS_DLQ_URL'),
      notifications: this.config.getOrThrow<string>('SQS_NOTIFICATIONS_DLQ_URL'),
      inventory: this.config.getOrThrow<string>('SQS_INVENTORY_DLQ_URL'),
    };
  }

  getQueueUrl(name: QueueName): string {
    return this.queueUrls[name];
  }

  getDlqUrl(name: QueueName): string {
    return this.dlqUrls[name];
  }

  getAllDlqUrls(): string[] {
    return Object.values(this.dlqUrls);
  }

  registerConsumer(queueUrl: string, consumer: BaseConsumer): void {
    this.consumers.push({ queueUrl, consumer });
  }

  async receiveMessages(queueUrl: string): Promise<Message[]> {
    const result = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: 20, // long polling — avoids busy-wait and reduces cost
        MessageAttributeNames: ['All'],
        AttributeNames: ['All'],
      }),
    );
    return result.Messages ?? [];
  }

  async deleteMessage(queueUrl: string, receiptHandle: string): Promise<void> {
    await this.client.send(
      new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: receiptHandle }),
    );
  }

  async nackMessage(queueUrl: string, receiptHandle: string, receiveCount: number): Promise<void> {
    const delaySeconds = this.computeBackoffSeconds(receiveCount);
    await this.client.send(
      new ChangeMessageVisibilityCommand({
        QueueUrl: queueUrl,
        ReceiptHandle: receiptHandle,
        VisibilityTimeout: delaySeconds,
      }),
    );
  }

  // Exponential backoff keyed on SQS's own : 2s, 4s, 8s, ... capped at MAX_BACKOFF_SECONDS
  private computeBackoffSeconds(receiveCount: number): number {
    const delay = BASE_BACKOFF_SECONDS * 2 ** Math.max(receiveCount - 1, 0);
    return Math.min(delay, MAX_BACKOFF_SECONDS);
  }

  onApplicationBootstrap(): void {
    this.running = true;
    for (const { queueUrl, consumer } of this.consumers) {
      this.poll(queueUrl, consumer);
    }
  }

  onApplicationShutdown(): void {
    this.running = false;
  }

  private async poll(queueUrl: string, consumer: BaseConsumer): Promise<void> {
    while (this.running) {
      try {
        const messages = await this.receiveMessages(queueUrl);
        for (const message of messages) {
          await consumer.process(message, queueUrl);
        }
      } catch (err) {
        this.logger.error(`Polling error on ${queueUrl}`, err);
      }
    }
  }
}
