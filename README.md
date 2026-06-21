# Nestjs-SNS-SQS
Use Amazon Simple Notification Service (SNS) and Amazon Simple Queue Service (SQS) together to build a reliable and scalable feature that allows different parts of the system to communicate asynchronously, ensure 100% of publish events are processed via queue (no direct sync calls), implement retry + dead-letter queue (DLQ) handlings

## Table of Contents

- [Project Structure](#project-structure)
- [How It Works](#how-it-works)
- [AWS Setup](#aws-setup)
- [DLQ: Dead Letter Queue](#dlq-dead-letter-queue)
  - [Setting Up the DLQ on AWS](#setting-up-the-dlq-on-aws)
  - [Verifying the Pipeline](#verifying-the-pipeline)
  - [Where does the message end up?](#where-does-the-message-end-up)
  - [Why bother with a DLQ?](#why-bother-with-a-dlq)
- [Idempotency](#idempotency)
- [Test Endpoints](#test-endpoints)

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

[⬆ Back to top](#table-of-contents)

## How It Works

1. **Publish** – A client calls `POST /orders`. `OrdersController` saves the order, then `SnsService` publishes an `ORDER_CREATED` event to the SNS topic and immediately returns `202 Accepted` (no waiting on consumers).
2. **Fan-out** – SNS fans the event out to every subscribed SQS queue (`orders-queue`, `notifications-queue`, `inventory-queue`), so each service gets its own copy.
3. **Consume** – Each module's consumer (`orders.consumer.ts`, `notifications.consumer.ts`, `inventory.consumer.ts`) extends `BaseConsumer`, which polls its queue and routes the message to a `handle()` method based on `eventType`.
4. **Ack / Retry** – If `handle()` succeeds, the message is deleted (ack). If it throws, `BaseConsumer` either deletes it right away (for `NonRetryableError`) or nacks it so SQS redelivers it later, up to the queue's max-retry setting.
5. **Dead Letter** – Once a message exceeds the max retries, SQS moves it to that queue's DLQ. `DlqConsumer` polls all DLQs and hands each message to `DeadLetterService`, which persists it as a `FailedEvent` for later inspection/replay.

[⬆ Back to top](#table-of-contents)

## AWS Setup

This is the infrastructure side — what needs to exist on AWS before the app can run.

**1. Create the resources**
- 1 SNS topic: `orders-topic` (Standard)
- 3 SQS queues: `orders-queue`, `notifications-queue`, `inventory-queue` (Standard)

> Standard SNS topics can only fan out to Standard SQS queues — not FIFO. Mixing them may look fine in the console, but messages simply won't be delivered.

**2. Subscribe each queue to the topic**

For each queue: `SNS → Topic → Create subscription → Protocol: SQS → paste the queue ARN`.

**3. Filter by event type**

All three queues are subscribed to the same topic, so without a filter every queue would receive every event. Add a **filter policy** on each subscription (not the topic) that matches on the `eventType` message attribute:

| Event Name      | Consumed by                                                |
|------------------|-------------------------------------------------------------|
| `ORDER_CREATED`  | `orders-queue`, `notifications-queue`, `inventory-queue`    |

This filter only works if the publisher actually sends that attribute. `SnsService.publish()` does this already — every `PublishCommand` includes a `MessageAttribute` named `eventType` with the event's string value (e.g. `ORDER_CREATED`). The attribute name on the subscription filter and the attribute key in code must match exactly — that's the bridge between AWS config and app code.

[⬆ Back to top](#table-of-contents)

## DLQ: Dead Letter Queue

A Dead Letter Queue is just a regular SQS queue used as a safety net: when a message keeps failing and exceeds the max retry count on its source queue, SQS automatically moves it there instead of retrying forever or losing it. It keeps permanently failing messages out of the way so they don't block the queue, while still keeping a record of them to fix later.

### Setting Up the DLQ on AWS

Creating a DLQ is the same as creating a standard queue:

1. **Create the DLQ** — same as the 3 source queues (Standard type, default settings are fine).
2. **Link it via a redrive policy** — on each source queue: `Edit → Dead-letter queue → Enable`, pick the DLQ from the dropdown, and set **Maximum receives** (e.g. 3–5) — how many delivery attempts before a message is moved to the DLQ.
3. **(Optional) Restrict redrive sources** — on the DLQ itself: `Edit → Dead-letter queue redrive allow policy` — limit which source queues are allowed to send it messages, or allow any.

[⬆ Back to top](#table-of-contents)

### Verifying the Pipeline

The `failed_events` table is the simplest pass/fail signal for the whole pipeline. If a row appears there after a failed delivery, retry → DLQ → capture is working end to end.

[⬆ Back to top](#table-of-contents)

### Where does the message end up?

Once a row shows up in `failed_events`, the message is **already gone** from the DLQ — `DlqConsumer` deletes it right after saving it to Postgres (see the `poll()` method in [dlq.consumer.ts](src/dead-letter/dlq.consumer.ts)). This is intentional: Postgres is the single source of truth for dead-lettered events, and the DLQs themselves stay empty instead of accumulating messages indefinitely.

[⬆ Back to top](#table-of-contents)

### Why bother with a DLQ?

- **Root-cause without data loss** – failed events are never silently dropped.
- **Manual or automated replay** – reprocess a `FailedEvent` once the underlying bug/dependency is fixed.
- **Operational visibility** – surfaces which event types or queues fail most often.
- **Alerting hook** – a new row can trigger a Slack/email alert instead of failures being discovered days later by accident.

[⬆ Back to top](#table-of-contents)

## Idempotency

SNS/SQS only guarantee **at-least-once delivery** — the same message can be delivered more than once (a consumer crashes after processing but before deleting the message, SNS retries a transient publish, etc.). Without protection, that's a real bug: `InventoryConsumer` would decrement stock twice for one order, and `NotificationsConsumer` would email a customer twice. Idempotency makes processing the same message N times equivalent to processing it once.

**How it works:**

1. **Claim** – Before running `handle()`, `BaseConsumer` calls `IdempotencyService.markIfNew(eventId)`, which runs `SET idem:<eventId> 1 EX 86400 NX` in Redis. This is atomic, so only the first caller for a given `eventId` gets the claim.
2. **New vs duplicate** – If the claim succeeds, processing continues as normal. If it doesn't (the `eventId` was already claimed), `handle()` is skipped entirely and the message is just deleted — it's already been processed.
3. **On success** – the message is deleted and the Redis claim stays for 24h, blocking any redelivery of that `eventId`.
4. **On retryable failure** – the claim is released (`DEL`) before the nack, so the next redelivery attempt isn't mistaken for a duplicate and skipped.
5. **On non-retryable failure** – the message is discarded and never redelivered, so there's nothing to release; the claim just expires naturally after the TTL.

[⬆ Back to top](#table-of-contents)

## Test Endpoints

`TestController` (prefix `/test`) exposes a few endpoints for poking the pipeline by hand, without going through the `/orders` flow.

| Endpoint | Method | What it does |
|---|---|---|
| `/test/publish` | `POST` | Publishes a normal `ORDER_CREATED` event with dummy data straight to SNS, so you can confirm publish → fan-out → consume works without creating a real order. |
| `/test/force-fail` | `POST` | Publishes an `ORDER_CREATED` event containing the `FORCE_FAIL_ITEM` sentinel. Every consumer (orders, notifications, inventory) recognizes it and throws, driving the message through real retries/backoff until it lands in each queue's DLQ — used to verify the whole failure path end to end. |
| `/test/messages/:queue` | `GET` | Peeks at a queue (`orders`, `notifications`, or `inventory`) without deleting anything — returns whatever messages are currently visible on it. |
| `/test/fan-out` | `DELETE` | Drains and deletes all messages from the 3 source queues — a cleanup helper for resetting state between test runs. |

[⬆ Back to top](#table-of-contents)
