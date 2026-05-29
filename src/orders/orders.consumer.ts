import { Injectable, Logger } from '@nestjs/common';
import { BaseConsumer } from '../common/base.consumer';
import { SqsService } from '../messaging/sqs.service';
import { SqsMessage } from '../common/interfaces/sqs-message.interface';

@Injectable()
export class OrdersConsumer extends BaseConsumer {
  protected readonly logger = new Logger(OrdersConsumer.name);

  constructor(protected readonly sqsService: SqsService) {
    super();
  }

  async handle(_message: SqsMessage): Promise<void> {
    // implemented in the orders feature step
  }
}
