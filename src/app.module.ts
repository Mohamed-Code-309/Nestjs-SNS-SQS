import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessagingModule } from './messaging/messaging.module';
import { OrdersModule } from './orders/orders.module';
import { NotificationsModule } from './notifications/notifications.module';
import { InventoryModule } from './inventory/inventory.module';
import { DeadLetterModule } from './dead-letter/dead-letter.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TestController } from './test.controller';
import { Order } from './orders/entities/order.entity';
import { InventoryItem } from './inventory/entities/inventory-item.entity';
import { FailedEvent } from './dead-letter/entities/failed-event.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.getOrThrow('DB_HOST'),
        port: config.getOrThrow<number>('DB_PORT'),
        username: config.getOrThrow('DB_USERNAME'),
        password: config.getOrThrow('DB_PASSWORD'),
        database: config.getOrThrow('DB_NAME'),
        entities: [Order, InventoryItem, FailedEvent],
        synchronize: true,
      }),
    }),
    MessagingModule,
    OrdersModule,
    NotificationsModule,
    InventoryModule,
    DeadLetterModule,
  ],
  controllers: [AppController, TestController],
  providers: [AppService],
})
export class AppModule { }
