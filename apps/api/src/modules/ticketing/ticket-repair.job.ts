import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobTimer, RecentWrites, type TimedJob } from '../../shared/job-timer';
import { BOOKING_TICKETING, type BookingTicketing } from '../booking/index';
import { IssueTickets } from './issue-tickets';

const BATCH = 50;
const RETRY_MS = 5 * 60_000;

/**
 * NFR-REL-02: issues tickets for bookings left CONFIRMED after a failed issuance. Safe to run
 * twice or at the same time as itself, because IssueTickets is idempotent per booking. Ticks every
 * minute, and reaches the database only after something was written, or five minutes after a run
 * that left a booking without its tickets (JobTimer).
 */
@Injectable()
export class TicketRepairJob implements TimedJob {
  private readonly logger = new Logger(TicketRepairJob.name);
  private readonly timer: JobTimer;

  constructor(
    @Inject(BOOKING_TICKETING) private readonly booking: BookingTicketing,
    private readonly issue: IssueTickets,
    writes: RecentWrites,
  ) {
    this.timer = new JobTimer(writes);
  }

  @Cron(CronExpression.EVERY_MINUTE, { name: 'ticket-repair', waitForCompletion: true })
  tick(): Promise<void> {
    return this.timer.runIfDue(new Date(), this);
  }

  async nextDue(): Promise<Date | null> {
    const left = await this.booking.awaitingTickets(1);
    return left.length > 0 ? new Date(Date.now() + RETRY_MS) : null;
  }

  async run(): Promise<void> {
    for (const bookingId of await this.booking.awaitingTickets(BATCH)) {
      try {
        await this.issue.execute(bookingId);
      } catch (error) {
        this.logger.warn({ bookingId, err: error }, 'Ticket repair will retry this booking');
      }
    }
  }
}
