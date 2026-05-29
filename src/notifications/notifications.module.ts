import { Module, OnModuleInit } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsConsumer } from './notifications.consumer';
import { SqsService } from '../messaging/sqs.service';

@Module({
  providers: [NotificationsService, NotificationsConsumer],
})
export class NotificationsModule implements OnModuleInit {
  constructor(
    private readonly sqsService: SqsService,
    private readonly notificationsConsumer: NotificationsConsumer,
  ) {}

  onModuleInit() {
    this.sqsService.registerConsumer(
      this.sqsService.getQueueUrl('notifications'),
      this.notificationsConsumer,
    );
  }
}
