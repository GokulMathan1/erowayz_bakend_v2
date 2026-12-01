import { Test, TestingModule } from '@nestjs/testing';
import { FirebaseNotificationService } from './firebase.notification.service';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  NotificationIdentifier,
  NotificationNavigationScreen,
} from 'src/notification/constants/notification.constants';

describe('FirebaseNotificationService', () => {
  let service: FirebaseNotificationService;
  let prismaMock: any;
  let firebaseAppMock: any;
  let sendMock: jest.Mock;

  beforeEach(async () => {
    sendMock = jest.fn().mockResolvedValue('msg-id-123');
    firebaseAppMock = {
      messaging: jest.fn().mockReturnValue({
        send: sendMock,
      }),
    };

    prismaMock = {
      notification: {
        create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
      },
      user: {
        findUnique: jest.fn(),
      },
      fCMToken: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FirebaseNotificationService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: 'FIREBASE_ADMIN', useValue: firebaseAppMock },
      ],
    }).compile();

    service = module.get<FirebaseNotificationService>(
      FirebaseNotificationService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('sendNotificationToAllSession - Guaranteed DB Log', () => {
    it('always persists notification to database even if user has 0 FCM tokens', async () => {
      // User found but has 0 tokens
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'usr-1',
        fcmToken: [],
        vendor: null,
      });

      await service.sendNotificationToAllSession({
        receiverId: 'usr-1',
        title: '🛒 New Order Received!',
        content: 'You received order #OD-100',
        isReceiverVendor: true,
        identifier: NotificationIdentifier.NEW_ORDER,
        screen: NotificationNavigationScreen.ORDER_DETAILS,
        orderId: 'OD-100',
      });

      // Verify DB creation was called
      expect(prismaMock.notification.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'usr-1',
          title: '🛒 New Order Received!',
          content: 'You received order #OD-100',
          identifier: NotificationIdentifier.NEW_ORDER,
          isRead: false,
          payload: expect.objectContaining({
            title: '🛒 New Order Received!',
            body: 'You received order #OD-100',
            receiverId: 'usr-1',
            isReceiverVendor: 'true',
            identifier: NotificationIdentifier.NEW_ORDER,
            screen: NotificationNavigationScreen.ORDER_DETAILS,
            soundType: 'NEW_ORDER',
            channelId: 'new_order_channel',
            sound: 'order_ring',
            orderId: 'OD-100',
          }),
        }),
      });

      // FCM send should NOT be called since tokens were empty
      expect(sendMock).not.toHaveBeenCalled();
    });

    it('persists to database and dispatches FCM push with custom audio when tokens exist', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'usr-2',
        fcmToken: [{ token: 'fcm-token-123' }],
        vendor: null,
      });

      await service.sendNotificationToAllSession({
        receiverId: 'usr-2',
        title: '🛒 New Booking Received!',
        content: 'New service booking #BK-500',
        isReceiverVendor: true,
        identifier: NotificationIdentifier.NEW_SERVICE_BOOKING,
        screen: NotificationNavigationScreen.SERVICE_BOOKING_DETAILS,
        bookingId: 'BK-500',
        vendorType: 'SERVICE',
      });

      // DB log verified
      expect(prismaMock.notification.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'usr-2',
          identifier: NotificationIdentifier.NEW_SERVICE_BOOKING,
          payload: expect.objectContaining({
            soundType: 'NEW_BOOKING',
            channelId: 'new_booking_channel',
            sound: 'booking_alert',
            screen: NotificationNavigationScreen.SERVICE_BOOKING_DETAILS,
          }),
        }),
      });

      // FCM push verified with custom audio & channel configuration
      expect(sendMock).toHaveBeenCalledTimes(1);
      expect(sendMock).toHaveBeenCalledWith(
        expect.objectContaining({
          token: 'fcm-token-123',
          data: expect.objectContaining({
            channelId: 'new_booking_channel',
            sound: 'booking_alert',
            soundType: 'NEW_BOOKING',
            screen: 'SERVICE_BOOKING_DETAILS',
          }),
          android: expect.objectContaining({
            notification: expect.objectContaining({
              channelId: 'new_booking_channel',
              sound: 'booking_alert',
            }),
          }),
          apns: expect.objectContaining({
            payload: expect.objectContaining({
              aps: expect.objectContaining({
                sound: 'booking_alert.caf',
              }),
            }),
          }),
        }),
      );
    });

    it('resolves CANCELLED sound and channel when status is CANCELLED', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'usr-3',
        fcmToken: [{ token: 'token-abc' }],
        vendor: null,
      });

      await service.sendNotificationToAllSession({
        receiverId: 'usr-3',
        title: '❌ Order Cancelled',
        content: 'Order #OD-999 was cancelled',
        isReceiverVendor: false,
        identifier: NotificationIdentifier.ORDER_STATUS_UPDATE,
        orderId: 'OD-999',
        isCancelled: true,
      });

      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          payload: expect.objectContaining({
            soundType: 'CANCELLED',
            channelId: 'order_cancelled_channel',
            sound: 'order_cancelled',
          }),
        }),
      });

      expect(sendMock).toHaveBeenCalledWith(
        expect.objectContaining({
          apns: expect.objectContaining({
            payload: expect.objectContaining({
              aps: expect.objectContaining({
                sound: 'order_cancelled.caf',
              }),
            }),
          }),
        }),
      );
    });
  });
});
