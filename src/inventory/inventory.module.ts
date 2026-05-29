import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryService } from './inventory.service';
import { InventoryConsumer } from './inventory.consumer';
import { InventoryController } from './inventory.controller';
import { SqsService } from '../messaging/sqs.service';
import { InventoryItem } from './entities/inventory-item.entity';

@Module({
  imports: [TypeOrmModule.forFeature([InventoryItem])],
  controllers: [InventoryController],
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
