import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrdersConsumer } from './orders.consumer';
import { SqsService } from '../messaging/sqs.service';
import { Order } from './entities/order.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Order])],
  controllers: [OrdersController],
  providers: [OrdersService, OrdersConsumer],
})
export class OrdersModule implements OnModuleInit {
  constructor(
    private readonly sqsService: SqsService,
    private readonly ordersConsumer: OrdersConsumer,
  ) {}

  onModuleInit() {
    this.sqsService.registerConsumer(
      this.sqsService.getQueueUrl('orders'),
      this.ordersConsumer,
    );
  }
}
