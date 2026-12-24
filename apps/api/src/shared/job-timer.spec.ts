import { EventEmitter2 } from '@nestjs/event-emitter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JobTimer, RecentWrites } from './job-timer';

const START = Date.UTC(2027, 0, 10, 8);
const at = (minute: number) => new Date(START + minute * 60_000);

/** A job whose next due time the test sets by hand; `run` and `nextDue` stand for its queries. */
function job(nextDue: Date | null = null) {
  const state = { nextDue };
  return {
    state,
    run: vi.fn(() => Promise.resolve()),
    nextDue: vi.fn(() => Promise.resolve(state.nextDue)),
  };
}

let writes: RecentWrites;
let timer: JobTimer;

beforeEach(() => {
  writes = new RecentWrites();
  timer = new JobTimer(writes);
});

/** Ticks once a minute, as the scheduler does. */
async function tick(work: ReturnType<typeof job>, from: number, to = from) {
  for (let minute = from; minute <= to; minute += 1) await timer.runIfDue(at(minute), work);
}

describe('NFR-REL-02 the scheduled jobs leave the database alone until something is due', () => {
  it('NFR-REL-02-T07 looks at once after a start, then only every hour while nothing is due', async () => {
    const work = job();

    await tick(work, 0);
    expect(work.run).toHaveBeenCalledTimes(1);

    await tick(work, 1, 59);
    expect(work.run).toHaveBeenCalledTimes(1);
    expect(work.nextDue).toHaveBeenCalledTimes(1);

    await tick(work, 60);
    expect(work.run).toHaveBeenCalledTimes(2);
  });

  it('NFR-REL-02-T08 runs in the minute the next piece of work falls due, not before', async () => {
    const work = job(at(15));
    await tick(work, 0, 14);
    expect(work.run).toHaveBeenCalledTimes(1);

    await tick(work, 15);
    expect(work.run).toHaveBeenCalledTimes(2);
  });

  it('NFR-REL-02-T09 looks again in the minute after anything was written, once per write', async () => {
    const work = job();
    await tick(work, 0, 5);
    // A traveler books at 5: the hold ends at 20.
    writes.note();
    work.state.nextDue = at(20);

    await tick(work, 6, 19);
    expect(work.run).toHaveBeenCalledTimes(2);
    await tick(work, 20);
    expect(work.run).toHaveBeenCalledTimes(3);
  });

  it('NFR-REL-02-T10 work that is still due after a run is tried again a minute later', async () => {
    const work = job(at(0));

    await tick(work, 0, 3);

    expect(work.run).toHaveBeenCalledTimes(4);
  });

  it('NFR-REL-02-T11 a run that throws is tried again a minute later, and the error is not hidden', async () => {
    const work = job();
    work.run.mockRejectedValueOnce(new Error('database down'));

    await expect(timer.runIfDue(at(0), work)).rejects.toThrow('database down');
    await tick(work, 1, 3);

    expect(work.run).toHaveBeenCalledTimes(2);
  });

  it('NFR-REL-02-T12 a write during a run is not missed', async () => {
    const work = job();
    work.nextDue.mockImplementationOnce(() => {
      writes.note();
      return Promise.resolve(null);
    });

    await tick(work, 0, 5);

    expect(work.run).toHaveBeenCalledTimes(2);
  });

  it('NFR-REL-02-T13 one job’s work wakes the others: events count as writes, before and after', async () => {
    const events = new EventEmitter2();
    writes.watch(events);
    const other = job();
    const otherTimer = new JobTimer(writes);
    await otherTimer.runIfDue(at(0), other);
    const work = job();
    // Payment recovery confirms a booking, and its observers write after the event is out.
    work.run.mockImplementationOnce(async () => {
      await events.emitAsync('BookingConfirmed', {});
      await otherTimer.runIfDue(at(1), other);
    });

    await tick(work, 1);
    await otherTimer.runIfDue(at(2), other);
    await otherTimer.runIfDue(at(3), other);

    // At 0, while the event was being handled, and once more when that run had finished.
    expect(other.run).toHaveBeenCalledTimes(3);
  });
});
