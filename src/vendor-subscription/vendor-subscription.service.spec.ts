import { Test, TestingModule } from '@nestjs/testing';
import { VendorSubscriptionService } from './vendor-subscription.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { SubscriptionService } from 'src/subscription/subscription.service';
import { EasebuzzService } from 'src/easebuzz/easebuzz.service';
import { ManualRefundService } from 'src/manual-refund/manual-refund.service';
import { MetadataService } from 'src/metadata/metadata.service';
import { FirebaseNotificationService } from 'src/firebase/firebase.notification.service';
import {
  NotificationIdentifier,
  NotificationNavigationScreen,
} from 'src/notification/constants/notification.constants';
import { BillingPeriod } from '@prisma/client';
import { calculateEndDate } from './utils/create-vendor-sub-utils';

describe('VendorSubscriptionService', () => {
  let service: VendorSubscriptionService;
  let prismaMock: any;
  let firebaseNotificationMock: any;
  let subscriptionServiceMock: any;

  beforeEach(async () => {
    prismaMock = {
      vendorSubscription: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
    };

    firebaseNotificationMock = {
      sendNotificationToAllSession: jest.fn().mockResolvedValue(true),
    };

    subscriptionServiceMock = {
      getSubPlanById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VendorSubscriptionService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ResponseService, useValue: {} },
        { provide: SubscriptionService, useValue: subscriptionServiceMock },
        { provide: EasebuzzService, useValue: {} },
        { provide: ManualRefundService, useValue: {} },
        { provide: MetadataService, useValue: {} },
        {
          provide: FirebaseNotificationService,
          useValue: firebaseNotificationMock,
        },
      ],
    }).compile();

    service = module.get<VendorSubscriptionService>(VendorSubscriptionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createVendorSubscription - Renewal Marking', () => {
    it('marks existing active subscription as isRenewed: true and renewalAlertSent: true when renewed', async () => {
      const existingSub = {
        id: 'sub-existing-1',
        vendorId: 'ven-1',
        endDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // expires in 5 days
        isActive: true,
      };

      const plan = {
        id: 'plan-monthly',
        name: 'Street Food Monthly',
        features: {},
        billingPeriod: BillingPeriod.MONTHLY,
        price: 999,
        discountPrice: 799,
      };

      subscriptionServiceMock.getSubPlanById.mockResolvedValue(plan);

      // checkCurrentAndFutureSubscription returns active existing and null future
      jest
        .spyOn(service, 'checkCurrentVendorSubscription')
        .mockResolvedValue(existingSub as any);
      jest
        .spyOn(service, 'checkFutureVendorSubscription')
        .mockResolvedValue(null as any);

      prismaMock.vendorSubscription.create.mockResolvedValue({
        id: 'sub-new-2',
        vendorId: 'ven-1',
        startDate: existingSub.endDate,
        endDate: new Date(existingSub.endDate.getTime() + 30 * 24 * 60 * 60 * 1000),
      });

      const payment = { id: 'pay-1', referenceId: 'plan-monthly' } as any;

      await service.createVendorSubscription({
        payment,
        vendorId: 'ven-1',
      });

      // Verify previous subscription was marked as renewed and alert processed
      expect(prismaMock.vendorSubscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-existing-1' },
        data: {
          isRenewed: true,
          renewalAlertSent: true,
        },
      });

      // Verify new subscription was created starting from existing endDate
      expect(prismaMock.vendorSubscription.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            vendorId: 'ven-1',
            startDate: existingSub.endDate,
          }),
        }),
      );
    });
  });

  describe('processSubscriptionExpiryAlerts - Expiry & Renewal Alerts', () => {
    it('alerts vendors whose subscription is expiring within 3 days and marks renewalAlertSent: true', async () => {
      const now = new Date();
      const expiringSub = {
        id: 'sub-expiring-1',
        vendorId: 'ven-1',
        planName: 'Pro Annual',
        planId: 'plan-pro',
        endDate: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000), // 2 days left
        isActive: true,
        isRenewed: false,
        renewalAlertSent: false,
        vendor: {
          id: 'ven-1',
          userId: 'user-vendor-1',
        },
      };

      prismaMock.vendorSubscription.findMany
        .mockResolvedValueOnce([expiringSub]) // expiring soon query
        .mockResolvedValueOnce([]); // expired query

      await service.processSubscriptionExpiryAlerts();

      expect(
        firebaseNotificationMock.sendNotificationToAllSession,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          receiverId: 'user-vendor-1',
          isReceiverVendor: true,
          title: '⚠️ Subscription Expiring Soon!',
          identifier: NotificationIdentifier.SUBSCRIPTION_EXPIRING_SOON,
          screen: NotificationNavigationScreen.SUBSCRIPTION_RENEWAL,
          planName: 'Pro Annual',
          daysLeft: '2',
        }),
      );

      expect(prismaMock.vendorSubscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-expiring-1' },
        data: { renewalAlertSent: true },
      });
    });

    it('marks expired subscriptions as isActive: false and alerts vendor if not renewed', async () => {
      const now = new Date();
      const expiredSub = {
        id: 'sub-expired-1',
        vendorId: 'ven-2',
        planName: 'Standard Plan',
        planId: 'plan-std',
        endDate: new Date(now.getTime() - 1000), // expired 1 sec ago
        isActive: true,
        isRenewed: false,
        vendor: {
          id: 'ven-2',
          userId: 'user-vendor-2',
        },
      };

      prismaMock.vendorSubscription.findMany
        .mockResolvedValueOnce([]) // expiring soon query
        .mockResolvedValueOnce([expiredSub]); // expired query

      await service.processSubscriptionExpiryAlerts();

      // Deactivated in DB
      expect(prismaMock.vendorSubscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-expired-1' },
        data: { isActive: false },
      });

      // Notification sent to vendor
      expect(
        firebaseNotificationMock.sendNotificationToAllSession,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          receiverId: 'user-vendor-2',
          isReceiverVendor: true,
          title: '⛔ Subscription Expired',
          identifier: NotificationIdentifier.SUBSCRIPTION_EXPIRED,
          screen: NotificationNavigationScreen.SUBSCRIPTION_RENEWAL,
          planName: 'Standard Plan',
        }),
      );
    });

    it('suppresses expired alert if subscription was already renewed in advance', async () => {
      const now = new Date();
      const renewedExpiredSub = {
        id: 'sub-renewed-1',
        vendorId: 'ven-3',
        planName: 'Standard Plan',
        planId: 'plan-std',
        endDate: new Date(now.getTime() - 1000),
        isActive: true,
        isRenewed: true, // already renewed!
        vendor: {
          id: 'ven-3',
          userId: 'user-vendor-3',
        },
      };

      prismaMock.vendorSubscription.findMany
        .mockResolvedValueOnce([]) // expiring soon query
        .mockResolvedValueOnce([renewedExpiredSub]); // expired query

      await service.processSubscriptionExpiryAlerts();

      // Still deactivated as historical record
      expect(prismaMock.vendorSubscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-renewed-1' },
        data: { isActive: false },
      });

      // Expired alert should NOT be sent
      expect(
        firebaseNotificationMock.sendNotificationToAllSession,
      ).not.toHaveBeenCalled();
    });

    it('suppresses expiring-soon alert and marks renewed if vendor has a future/referral subscription', async () => {
      const now = new Date();
      const expiringSub = {
        id: 'sub-expiring-future-1',
        vendorId: 'ven-4',
        planName: 'Monthly Plan',
        planId: 'plan-mo',
        endDate: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
        isActive: true,
        isRenewed: false,
        renewalAlertSent: false,
        vendor: {
          id: 'ven-4',
          userId: 'user-vendor-4',
        },
      };

      prismaMock.vendorSubscription.findMany
        .mockResolvedValueOnce([expiringSub]) // expiring soon query
        .mockResolvedValueOnce([]); // expired query

      prismaMock.vendorSubscription.findFirst.mockResolvedValueOnce({
        id: 'sub-referral-next',
      });

      await service.processSubscriptionExpiryAlerts();

      expect(
        firebaseNotificationMock.sendNotificationToAllSession,
      ).not.toHaveBeenCalled();

      expect(prismaMock.vendorSubscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-expiring-future-1' },
        data: { isRenewed: true, renewalAlertSent: true },
      });
    });
  });

  describe('calculateEndDate - All Billing Periods', () => {
    it('calculates endDate accurately for WEEKLY, TWO_WEEKS, MONTHLY, THREE_MONTHS, SIX_MONTHS, YEARLY', () => {
      const start = new Date('2026-01-15T10:00:00.000Z');

      expect(calculateEndDate(start, BillingPeriod.WEEKLY).toISOString()).toBe(
        '2026-01-22T10:00:00.000Z',
      );
      expect(
        calculateEndDate(start, BillingPeriod.TWO_WEEKS).toISOString(),
      ).toBe('2026-01-29T10:00:00.000Z');
      expect(calculateEndDate(start, BillingPeriod.MONTHLY).toISOString()).toBe(
        '2026-02-15T10:00:00.000Z',
      );
      expect(
        calculateEndDate(start, BillingPeriod.THREE_MONTHS).toISOString(),
      ).toBe('2026-04-15T10:00:00.000Z');
      expect(
        calculateEndDate(start, BillingPeriod.SIX_MONTHS).toISOString(),
      ).toBe('2026-07-15T10:00:00.000Z');
      expect(calculateEndDate(start, BillingPeriod.YEARLY).toISOString()).toBe(
        '2027-01-15T10:00:00.000Z',
      );
    });

    it('throws error for unknown billing period', () => {
      const start = new Date('2026-01-15T10:00:00.000Z');
      expect(() => calculateEndDate(start, 'INVALID_PERIOD')).toThrow(
        'Unknown billing period: INVALID_PERIOD',
      );
    });
  });
});
