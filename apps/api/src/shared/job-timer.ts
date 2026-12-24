import { Injectable } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';

/**
 * Scheduled jobs tick every minute, but a hosted database that is asked something every minute
 * never sleeps, and a free Neon plan runs out of hours before the month ends. So a tick only
 * reaches the database when there can be something to do.
 */

/** Even with nothing due, look this often: another process may have written to the database. */
const SAFETY_NET_MS = 60 * 60_000;

/** Counts what may have created work for a job: write requests and domain events. */
@Injectable()
export class RecentWrites {
  private count = 0;

  get total(): number {
    return this.count;
  }

  note(): void {
    this.count += 1;
  }

  /** Every event tells of a change, whoever published it: a request or another job. */
  watch(events: EventEmitter2): void {
    events.onAny(() => this.note());
  }
}

export interface TimedJob {
  run(): Promise<unknown>;
  /** When this job next has work, read from the database after a run; null when none is known. */
  nextDue(): Promise<Date | null>;
}

/** One job's memory of when to look at the database next. Starts due, for work left by a crash. */
export class JobTimer {
  private nextAt = 0;
  private writesSeen = 0;

  constructor(private readonly writes: RecentWrites) {}

  /** Runs the job when its work is due or something was written since; otherwise does nothing. */
  async runIfDue(now: Date, job: TimedJob): Promise<void> {
    // Taken before the run, so a write that arrives while it runs is looked at next time.
    const writes = this.writes.total;
    if (writes === this.writesSeen && now.getTime() < this.nextAt) return;

    await job.run();
    // Observers may still have been writing when another job last looked.
    if (this.writes.total !== writes) this.writes.note();
    const next = await job.nextDue();

    // Reached only when both worked: after a failure the next tick simply tries again.
    this.nextAt = Math.min(next?.getTime() ?? Infinity, now.getTime() + SAFETY_NET_MS);
    this.writesSeen = writes;
  }
}
