import { Controller, Post, Get, Body, HttpCode } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { SnsService } from '../messaging/sns.service';
import { CreateOrderDto } from './dtos/create-order.dto';
import { EventType } from '../messaging/event-types.enum';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly snsService: SnsService,
  ) {}

  @Post()
  @HttpCode(202)
  async create(@Body() dto: CreateOrderDto) {
    const order = await this.ordersService.create(dto);
    await this.snsService.publish(EventType.ORDER_CREATED, order);
    return order;
  }

  @Get()
  findAll() {
    return this.ordersService.findAll();
  }
}
