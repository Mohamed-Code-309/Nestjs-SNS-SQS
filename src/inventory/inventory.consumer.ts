import { Injectable, Logger } from '@nestjs/common';
import { BaseConsumer } from '../common/base.consumer';
import { SqsService } from '../messaging/sqs.service';
import { SqsMessage } from '../common/interfaces/sqs-message.interface';
import { InventoryService } from './inventory.service';
import { EventType } from '../messaging/event-types.enum';
import { Order } from '../orders/entities/order.entity';

@Injectable()
export class InventoryConsumer extends BaseConsumer {
  protected readonly logger = new Logger(InventoryConsumer.name);

  constructor(
    protected readonly sqsService: SqsService,
    private readonly inventoryService: InventoryService,
  ) {
    super();
  }

  async handle(message: SqsMessage): Promise<void> {
    if (message.eventType !== EventType.ORDER_CREATED) return;

    const order = message.payload as unknown as Order;
    await this.inventoryService.decrementStock(order);
  }
}
