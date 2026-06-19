import { Controller, Post, Delete, Get, Param } from '@nestjs/common';
import { SnsService } from './messaging/sns.service';
import { SqsService } from './messaging/sqs.service';
import { EventType } from './messaging/event-types.enum';
import { FORCE_FAIL_ITEM } from './common/force-fail.constant';
import {
  ReceiveMessageCommand,
  DeleteMessageCommand,
  Message,
} from '@aws-sdk/client-sqs';

@Controller('test')
export class TestController {
  constructor(
    private readonly snsService: SnsService,
    private readonly sqsService: SqsService,
  ) { }

  @Post('publish')
  async publish() {
    const messageId = await this.snsService.publish(
      EventType.ORDER_CREATED,
      {
        orderId: 'test-order-001',
        item: 'laptop',
        quantity: 1,
      },
    );

    return {
      published: true,
      snsMessageId: messageId
    };
  }

  // Fans out to orders/notifications/inventory consumers (all subscribed to ORDER_CREATED).
  // Each consumer sees the FORCE_FAIL_ITEM sentinel and throws a retryable error,
  // triggering the real nack/backoff/redrive path so it lands in the matching DLQ.
  @Post('force-fail')
  async forceFail() {
    const messageId = await this.snsService.publish(EventType.ORDER_CREATED, {
      id: `force-fail-${Date.now()}`,
      item: FORCE_FAIL_ITEM,
      quantity: 1,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });

    return {
      published: true,
      snsMessageId: messageId,
      note: 'This message will fail in orders, notifications, and inventory consumers and dead-letter after maxReceiveCount is exceeded on each queue.',
    };
  }

  @Get('messages/:queue')
  async getMessages(
    @Param('queue') queue: 'orders' | 'notifications' | 'inventory',
  ) {
    const queueUrl = this.sqsService.getQueueUrl(queue);

    const res = await this.sqsService.receiveMessages(queueUrl);

    return {
      queue,
      messages: res.map((m) => ({
        messageId: m.MessageId,
        body: JSON.parse(m.Body ?? '{}'),
      })),
    };
  }

  @Delete('fan-out')
  async cleanUp() {
    const queues = {
      orders: this.sqsService.getQueueUrl('orders'),
      notifications: this.sqsService.getQueueUrl('notifications'),
      inventory: this.sqsService.getQueueUrl('inventory'),
    };

    const deleted: Record<string, number> = {};

    for (const [name, url] of Object.entries(queues)) {
      let count = 0;
      let messages: Message[] = [];

      do {
        const res = await (this.sqsService as any).client.send(
          new ReceiveMessageCommand({
            QueueUrl: url,
            MaxNumberOfMessages: 10,
            WaitTimeSeconds: 1,
          }),
        );
        messages = res.Messages ?? [];

        for (const m of messages) {
          await (this.sqsService as any).client.send(
            new DeleteMessageCommand({
              QueueUrl: url,
              ReceiptHandle: m.ReceiptHandle,
            }),
          );
          count++;
        }
      } while (messages.length > 0);

      deleted[name] = count;
    }

    return { deleted };
  }
}
