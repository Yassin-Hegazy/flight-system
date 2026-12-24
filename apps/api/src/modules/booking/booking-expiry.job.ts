import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobTimer, RecentWrites, type TimedJob } from '../../shared/job-timer';
import { CLOCK, type Clock } from '../../shared/time';
import { BOOKING_EXPIRY, type BookingExpiry } from './expire-bookings';

/**
 * The scheduled trigger for US-BK-07. A tick every minute meets the story's "at least once a
 * minute"; it reaches the database only when a hold has ended or something was written (JobTimer).
 * A failed run is simply retried by the next one and must never crash the process.
 */
@Injectable()
export class BookingExpiryJob implements TimedJob {
  private readonly logger = new Logger(BookingExpiryJob.name);
  private readonly timer: JobTimer;

  constructor(
    @Inject(BOOKING_EXPIRY) private readonly expiry: BookingExpiry,
    @Inject(CLOCK) private readonly clock: Clock,
    writes: RecentWrites,
  ) {
    this.timer = new JobTimer(writes);
  }

  @Cron(CronExpression.EVERY_MINUTE, { name: 'booking-expiry', waitForCompletion: true })
  tick(): Promise<void> {
    return this.timer.runIfDue(this.clock.now(), this);
  }

  nextDue(): Promise<Date | null> {
    return this.expiry.nextExpiry();
  }

  async run(): Promise<void> {
    try {
      const expired = await this.expiry.expireOverdue(this.clock.now());
      if (expired > 0) this.logger.log({ expired }, 'Unpaid bookings expired');
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      this.logger.error(
        { err: { name: failure.name, message: failure.message } },
        'Booking expiry run failed',
      );
    }
  }
}
