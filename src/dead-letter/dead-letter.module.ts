import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeadLetterService } from './dead-letter.service';
import { DlqConsumer } from './dlq.consumer';
import { FailedEvent } from './entities/failed-event.entity';

@Module({
  imports: [TypeOrmModule.forFeature([FailedEvent])],
  providers: [DeadLetterService, DlqConsumer],
})
export class DeadLetterModule {}
