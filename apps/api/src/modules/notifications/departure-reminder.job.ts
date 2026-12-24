import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobTimer, RecentWrites, type TimedJob } from '../../shared/job-timer';
import { CLOCK, type Clock } from '../../shared/time';
import { DEPARTURE_REMINDERS_API, type DepartureRemindersApi } from './notifications-api';

/**
 * The scheduled trigger for departure reminders. It ticks every minute, and reaches the database
 * when a departure enters its 23-to-24-hour window, every 10 minutes while one is inside it (the
 * story needs 15), and after something was written (JobTimer). ScheduleModule is registered in
 * config/jobs.module.ts and finds this class by its decorator.
 */
@Injectable()
export class DepartureReminderJob implements TimedJob {
  private readonly logger = new Logger(DepartureReminderJob.name);
  private readonly timer: JobTimer;

  constructor(
    @Inject(DEPARTURE_REMINDERS_API) private readonly reminders: DepartureRemindersApi,
    @Inject(CLOCK) private readonly clock: Clock,
    writes: RecentWrites,
  ) {
    this.timer = new JobTimer(writes);
  }

  @Cron(CronExpression.EVERY_MINUTE, { name: 'departure-reminders', waitForCompletion: true })
  tick(): Promise<void> {
    return this.timer.runIfDue(this.clock.now(), this);
  }

  nextDue(): Promise<Date | null> {
    return this.reminders.nextReminderAt(this.clock.now());
  }

  async run(): Promise<void> {
    try {
      const sent = await this.reminders.sendDueReminders(this.clock.now());
      if (sent > 0) this.logger.log({ sent }, 'Departure reminders sent');
    } catch (error) {
      // A failed run is simply retried by the next one; it must never crash the process.
      const failure = error instanceof Error ? error : new Error(String(error));
      this.logger.error(
        { err: { name: failure.name, message: failure.message } },
        'Departure reminder run failed',
      );
    }
  }
}
