import { Controller, Post, Body } from '@nestjs/common';
import { IsString, IsInt, Min } from 'class-validator';
import { InventoryService } from './inventory.service';

class SeedInventoryDto {
  @IsString()
  item: string;

  @IsInt()
  @Min(0)
  stock: number;
}

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post()
  seed(@Body() dto: SeedInventoryDto) {
    return this.inventoryService.seed(dto.item, dto.stock);
  }
}
