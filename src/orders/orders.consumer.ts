import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseConsumer } from '../common/base.consumer';
import { SqsService } from '../messaging/sqs.service';
import { IdempotencyService } from '../messaging/idempotency.service';
import { SqsMessage } from '../common/interfaces/sqs-message.interface';
import { EventType } from '../messaging/event-types.enum';
import { FORCE_FAIL_ITEM } from '../common/force-fail.constant';
import { Order } from './entities/order.entity';
import { OrderStatus } from './enums/order-status.enum';

@Injectable()
export class OrdersConsumer extends BaseConsumer {
  protected readonly logger = new Logger(OrdersConsumer.name);

  constructor(
    protected readonly sqsService: SqsService,
    protected readonly idempotencyService: IdempotencyService,
    @InjectRepository(Order)
    private readonly ordersRepo: Repository<Order>,
  ) {
    super();
  }

  async handle(message: SqsMessage): Promise<void> {
    if (message.eventType !== EventType.ORDER_CREATED) return;

    const order = message.payload as unknown as Order;
    if (order.item === FORCE_FAIL_ITEM) {
      throw new Error('Forced test failure for DLQ testing (orders)');
    }

    await this.ordersRepo.update(order.id, { status: OrderStatus.CONFIRMED });
    this.logger.log(`Order ${order.id} confirmed`);
  }
}
