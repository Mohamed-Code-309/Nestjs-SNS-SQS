import { Injectable, Logger } from '@nestjs/common';
import { Order } from '../orders/entities/order.entity';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  notifyOrderCreated(order: Order): void {
    // stub — replace with real email/SMS provider later
    this.logger.log(
      `[EMAIL] Order ${order.id} received — item: ${order.item}, qty: ${order.quantity}`,
    );
  }
}
