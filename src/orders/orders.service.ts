import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './entities/order.entity';
import { CreateOrderDto } from './dtos/create-order.dto';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly ordersRepo: Repository<Order>,
  ) {}

  create(dto: CreateOrderDto): Promise<Order> {
    const order = this.ordersRepo.create(dto);
    return this.ordersRepo.save(order);
  }

  findAll(): Promise<Order[]> {
    return this.ordersRepo.find();
  }
}
