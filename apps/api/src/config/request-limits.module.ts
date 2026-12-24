import { type ExecutionContext, Injectable, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, type ThrottlerLimitDetail, ThrottlerModule } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { tooManyRequests } from '../shared/errors';
import { visitorOf } from '../shared/request-limit';
import type { Env } from './env';

const MINUTE_MS = 60_000;
/** Far more than a person clicking around sends: a page needs a handful. */
const PER_VISITOR = 300;

/** Answers in the shared error shape, and says how long to wait. */
@Injectable()
class RequestLimitGuard extends ThrottlerGuard {
  protected override throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const seconds = Math.max(1, Math.ceil(detail.timeToBlockExpire));
    context.switchToHttp().getResponse<Response>().setHeader('Retry-After', seconds);
    return Promise.reject(tooManyRequests());
  }
}

/**
 * Limits per visitor and minute (NFR-SEC-05), counted in memory, so each copy of the API counts for itself. "visitor"
 * counts every route together, "route" each route on its own; AtMostPerMinute tightens the second
 * where a request costs an email, a password check or a large read.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        skipIf: () => config.get('REQUEST_LIMITS', { infer: true }) !== 'on',
        getTracker: (request) => visitorOf(request as Request),
        setHeaders: false,
        throttlers: [
          {
            name: 'visitor',
            ttl: MINUTE_MS,
            limit: PER_VISITOR,
            generateKey: (_context, visitor) => `visitor ${visitor}`,
          },
          { name: 'route', ttl: MINUTE_MS, limit: PER_VISITOR },
        ],
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: RequestLimitGuard }],
})
export class RequestLimitsModule {}
