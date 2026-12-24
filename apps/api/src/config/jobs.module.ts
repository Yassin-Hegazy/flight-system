import { Global, type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import type { NextFunction, Request, Response } from 'express';
import { RecentWrites } from '../shared/job-timer';

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * The scheduler, and the one place that tells the scheduled jobs that something was written: any
 * request that is not a read, once it is over, and any domain event. A job never has to be told by
 * name, so a new route or event cannot forget one.
 */
@Global()
@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [
    {
      provide: RecentWrites,
      useFactory: (events: EventEmitter2) => {
        const writes = new RecentWrites();
        writes.watch(events);
        return writes;
      },
      inject: [EventEmitter2],
    },
  ],
  exports: [RecentWrites],
})
export class JobsModule implements NestModule {
  constructor(private readonly writes: RecentWrites) {}

  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply((request: Request, response: Response, next: NextFunction) => {
        // "close" comes after the answer, and also when the traveler hangs up halfway.
        if (!READS.has(request.method)) response.once('close', () => this.writes.note());
        next();
      })
      .forRoutes('*');
  }
}
