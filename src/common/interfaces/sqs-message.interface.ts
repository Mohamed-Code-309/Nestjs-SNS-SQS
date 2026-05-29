import { EventType } from '../../messaging/event-types.enum';

export interface SqsMessage<T = Record<string, unknown>> {
  eventId: string; //for Idempotency and tracking
  eventType: EventType;
  timestamp: string;
  payload: T;
}
