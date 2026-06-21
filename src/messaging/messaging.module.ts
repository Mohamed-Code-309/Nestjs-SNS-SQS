import { Global, Module } from '@nestjs/common';
import { SnsService } from './sns.service';
import { SqsService } from './sqs.service';
import { IdempotencyService } from './idempotency.service';

@Global()
@Module({
  providers: [SnsService, SqsService, IdempotencyService],
  exports: [SnsService, SqsService, IdempotencyService],
})
export class MessagingModule {}
