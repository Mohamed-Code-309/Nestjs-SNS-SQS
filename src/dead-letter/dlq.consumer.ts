import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { SqsService } from '../messaging/sqs.service';
import { DeadLetterService } from './dead-letter.service';

@Injectable()
export class DlqConsumer implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DlqConsumer.name);
  private running = false;

  constructor(
    private readonly sqsService: SqsService,
    private readonly deadLetterService: DeadLetterService,
  ) {}

  onApplicationBootstrap(): void {
    this.running = true;
    for (const dlqUrl of this.sqsService.getAllDlqUrls()) {
      this.poll(dlqUrl);
    }
  }

  onApplicationShutdown(): void {
    this.running = false;
  }

  private async poll(dlqUrl: string): Promise<void> {
    while (this.running) {
      try {
        const messages = await this.sqsService.receiveMessages(dlqUrl);
        for (const message of messages) {
          await this.deadLetterService.capture(dlqUrl, message);
          await this.sqsService.deleteMessage(dlqUrl, message.ReceiptHandle!);
        }
      } catch (err) {
        this.logger.error(`Polling error on DLQ ${dlqUrl}`, err);
      }
    }
  }
}
