import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryItem } from './entities/inventory-item.entity';
import { Order } from '../orders/entities/order.entity';
import { NonRetryableError } from '../common/non-retryable.error';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
  ) {}

  async seed(item: string, stock: number): Promise<InventoryItem> {
    const existing = await this.inventoryRepo.findOneBy({ item });
    if (existing) {
      await this.inventoryRepo.update(existing.id, { stock });
      return { ...existing, stock };
    }
    return this.inventoryRepo.save(this.inventoryRepo.create({ item, stock }));
  }

  async decrementStock(order: Order): Promise<void> {
    const item = await this.inventoryRepo.findOneBy({ item: order.item });

    if (!item) {
      // throw new NonRetryableError(`Inventory item not found: ${order.item}`);
      throw new Error("checking DLQ");
    }

    if (item.stock < order.quantity) {
      throw new NonRetryableError(
        `Insufficient stock for ${order.item}: requested ${order.quantity}, available ${item.stock}`,
      );
    }

    await this.inventoryRepo.update(item.id, { stock: item.stock - order.quantity });
    this.logger.log(`Stock decremented for ${order.item}: ${item.stock} → ${item.stock - order.quantity}`);
  }
}
