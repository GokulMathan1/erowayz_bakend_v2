import { Processor, Process } from '@nestjs/bull';
import { Injectable } from '@nestjs/common';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';

@Processor('subscriptionAlerts')
@Injectable()
export class SubscriptionExpiryProcessor {
  constructor(
    private readonly vendorSubscriptionService: VendorSubscriptionService,
  ) {}

  @Process('subscription-expiry-alerts-job')
  async handleSubscriptionExpiryAlerts(): Promise<void> {
    await this.vendorSubscriptionService.processSubscriptionExpiryAlerts();
  }
}
