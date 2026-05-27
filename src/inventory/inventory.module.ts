import { Module } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { InventoryConsumer } from './inventory.consumer';

@Module({
  providers: [InventoryService, InventoryConsumer],
})
export class InventoryModule {}
