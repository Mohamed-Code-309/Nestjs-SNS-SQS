import { Module, OnModuleInit } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { InventoryConsumer } from './inventory.consumer';
import { SqsService } from '../messaging/sqs.service';

@Module({
  providers: [InventoryService, InventoryConsumer],
})
export class InventoryModule implements OnModuleInit {
  constructor(
    private readonly sqsService: SqsService,
    private readonly inventoryConsumer: InventoryConsumer,
  ) {}

  onModuleInit() {
    this.sqsService.registerConsumer(
      this.sqsService.getQueueUrl('inventory'),
      this.inventoryConsumer,
    );
  }
}
