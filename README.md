# Nestjs-SNS-SQS
Use Amazon Simple Notification Service (SNS) and Amazon Simple Queue Service (SQS) together to build a reliable and scalable feature that allows different parts of the system to communicate asynchronously, ensure 100% of publish events are processed via queue (no direct sync calls), implement retry + dead-letter queue (DLQ) handlings

## Project Structure

```
nestjs-sns-sqs/                          ← project root
│
├── main.ts                              ← app entry point (HTTP server)
├── app.module.ts                        ← root module, imports all features
│
└── src/
    │
    ├── messaging/                         ← core SNS/SQS abstraction layer
    │   ├── messaging.module.ts            ← @Global(), exports Sns + Sqs services
    │   ├── sns.service.ts                 ← ONLY publisher — wraps SNS PublishCommand
    │   ├── sqs.service.ts                 ← polls queues, acks/nacks, startAllConsumers()
    │   ├── idempotency.service.ts         ← Redis dedup — prevents double-processing
    │   └── event-types.enum.ts            ← shared event name contract
    │
    ├── common/                            ← shared base classes and interfaces
    │   ├── base.consumer.ts               ← abstract class all consumers extend
    │   └── interfaces/
    │       └── sqs-message.interface.ts   ← typed SQS envelope
    │
    ├── orders/                            ← HTTP entry point, publishes events
    │   ├── orders.module.ts
    │   ├── orders.controller.ts           ← POST /orders → publish → 202 Accepted
    │   ├── orders.service.ts              ← business logic, DB persistence
    │   ├── orders.consumer.ts             ← polls orders-queue, saves to DB
    │   ├── entities/
    │   │   └── order.entity.ts
    │   └── dto/
    │       └── create-order.dto.ts
    │
    ├── notifications/                     ← decoupled, listens on notifications-queue
    │   ├── notifications.module.ts
    │   ├── notifications.consumer.ts      ← polls queue, routes by eventType
    │   └── notifications.service.ts       ← sends email/SMS, no knowledge of orders
    │
    ├── inventory/                         ← decoupled, listens on inventory-queue
    │   ├── inventory.module.ts
    │   ├── inventory.consumer.ts          ← polls queue, routes by eventType
    │   └── inventory.service.ts           ← decrements stock, throws on insufficient
    │
    └── dead-letter/                       ← captures messages that exhaust retries (DLQ)
        ├── dead-letter.module.ts
        ├── dead-letter.service.ts         ← persists failed events for inspection/replay
        ├── dlq.consumer.ts                ← polls the DLQ, hands messages to DeadLetterService
        └── entities/
            └── failed-event.entity.ts     ← stores sourceQueue, eventId, eventType, body, receive count
```
