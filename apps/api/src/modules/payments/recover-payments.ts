import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobTimer, RecentWrites, type TimedJob } from '../../shared/job-timer';
import { PAYMENT_GATEWAY, type PaymentGateway } from './gateway/payment-gateway';
import { PaymentsRepository } from './payments.repository';
import { RefundPayments } from './refund-payments';
import { SettleCharge } from './settle-charge';

/**
 * Finishes payments and refunds the gateway left without an answer. Ticks every minute, and reaches
 * the database only when an attempt or a refund is due or something was written (JobTimer).
 */
@Injectable()
export class RecoverPayments implements TimedJob {
  private readonly logger = new Logger(RecoverPayments.name);
  private readonly timer: JobTimer;

  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly payments: PaymentsRepository,
    private readonly settle: SettleCharge,
    private readonly refunds: RefundPayments,
    writes: RecentWrites,
  ) {
    this.timer = new JobTimer(writes);
  }

  @Cron(CronExpression.EVERY_MINUTE, { name: 'recover-payments', waitForCompletion: true })
  tick(): Promise<void> {
    return this.timer.runIfDue(new Date(), this);
  }

  async nextDue(): Promise<Date | null> {
    const due = [await this.payments.nextRecovery(), await this.refunds.nextRetry()];
    const times = due.flatMap((at) => (at ? [at.getTime()] : []));
    return times.length > 0 ? new Date(Math.min(...times)) : null;
  }

  async run(now = new Date()): Promise<void> {
    for (const payment of await this.payments.claimRecoveries(now)) {
      try {
        const charge = await this.gateway.lookup(payment.id);
        if (charge.status === 'SUCCEEDED') await this.settle.execute(payment.id, charge);
        if (charge.status === 'DECLINED') await this.payments.fail(payment.id, charge.reason);
      } catch {
        this.logger.warn({ paymentId: payment.id }, 'Payment recovery will retry');
      }
    }
    await this.refunds.sendDue(now);
  }
}
