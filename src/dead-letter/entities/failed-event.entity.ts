import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('failed_events')
export class FailedEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  sourceQueue: string;

  @Column({ nullable: true })
  eventId: string;

  @Column({ nullable: true })
  eventType: string;

  @Column('text')
  body: string;

  @Column('int', { default: 0 })
  approximateReceiveCount: number;

  @CreateDateColumn()
  deadLetteredAt: Date;
}
