import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { app } from 'firebase-admin';
import { FCMToken, Prisma, Staff, User, Vendor } from '@prisma/client';
import {
  NotificationIdentifier,
  resolveNotificationSound,
  resolveScreenForIdentifier,
} from 'src/notification/constants/notification.constants';

export type ReceiverWithVendorAndStaff = User & {
  fcmToken: FCMToken[];
  vendor?:
    | (Vendor & {
        staff: (Staff & {
          user: User & {
            fcmToken: FCMToken[];
          };
        })[];
      })
    | null;
};

@Injectable()
export class FirebaseNotificationService {
  private readonly logger = new Logger(FirebaseNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject('FIREBASE_ADMIN') private readonly firebaseApp: app.App,
  ) {}

  async sendNotification(
    token: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<boolean> {
    const channelId = data?.channelId ?? 'default_channel';
    const sound = data?.sound ?? 'default';
    const iosSound =
      sound === 'order_ring'
        ? 'order_ring.caf'
        : sound === 'booking_alert'
          ? 'booking_alert.caf'
          : sound === 'order_cancelled'
            ? 'order_cancelled.caf'
            : 'default';

    const message: any = {
      token,
      data: {
        title,
        body,
        ...data,
      },
      notification: {
        title,
        body,
      },
      android: {
        priority: 'high',
        notification: {
          channelId,
          sound,
          priority: 'high',
          defaultSound: sound === 'default',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: iosSound,
            badge: 1,
            contentAvailable: true,
          },
        },
      },
    };

    try {
      await this.firebaseApp.messaging().send(message);
      return true;
    } catch (error) {
      this.logger.warn(`Failed to send notification to token: ${token}`, error);
      return false;
    }
  }

  async sendNotificationToAllSession({
    receiverId,
    content,
    isReceiverVendor,
    title,
    identifier,
    ...meta
  }: {
    receiverId: string;
    content: string;
    isReceiverVendor: boolean;
    title: string;
    identifier?: string;
    [key: string]: unknown;
  }) {
    try {
      // 1. Resolve notification identifier
      let resolvedIdentifier = identifier;
      if (!resolvedIdentifier) {
        if (title.includes('New Order') || title.includes('order received')) {
          resolvedIdentifier = NotificationIdentifier.NEW_ORDER;
        } else if (
          title.includes('New Booking') &&
          meta.vendorType === 'SERVICE'
        ) {
          resolvedIdentifier = NotificationIdentifier.NEW_SERVICE_BOOKING;
        } else if (
          title.includes('New Booking') &&
          meta.vendorType === 'BANNER'
        ) {
          resolvedIdentifier = NotificationIdentifier.NEW_BANNER_BOOKING;
        } else if (meta.bloodRequestId) {
          resolvedIdentifier = NotificationIdentifier.BLOOD_REQUEST;
        } else if (meta.orderId) {
          resolvedIdentifier = NotificationIdentifier.ORDER_STATUS_UPDATE;
        } else if (meta.bookingId) {
          resolvedIdentifier =
            meta.vendorType === 'BANNER'
              ? NotificationIdentifier.BANNER_BOOKING_STATUS_UPDATE
              : NotificationIdentifier.SERVICE_BOOKING_STATUS_UPDATE;
        } else if (
          meta.isSubscriptionAlert ||
          title.toLowerCase().includes('subscription')
        ) {
          resolvedIdentifier = title.toLowerCase().includes('expired')
            ? NotificationIdentifier.SUBSCRIPTION_EXPIRED
            : NotificationIdentifier.SUBSCRIPTION_EXPIRING_SOON;
        } else {
          resolvedIdentifier = NotificationIdentifier.GENERAL;
        }
      }

      // 2. Resolve screen target and custom audio config
      const screenTarget =
        (meta.screen as string) ??
        resolveScreenForIdentifier(resolvedIdentifier);
      const soundConfig = resolveNotificationSound(resolvedIdentifier, {
        ...meta,
        content,
        title,
      });

      // 3. Construct unified payload (shares identical fields between push data and DB payload)
      const unifiedPayload: Record<string, string> = {
        title,
        body: content,
        receiverId,
        isReceiverVendor: String(isReceiverVendor),
        identifier: resolvedIdentifier,
        screen: screenTarget,
        soundType: soundConfig.soundType,
        channelId: soundConfig.channelId,
        sound: soundConfig.androidSound,
      };

      for (const [key, value] of Object.entries(meta)) {
        if (value !== undefined && value !== null) {
          unifiedPayload[key] =
            typeof value === 'object' ? JSON.stringify(value) : String(value);
        }
      }

      // 4. ALWAYS persist notification in database log (even if user has 0 FCM tokens)
      try {
        await this.prisma.notification.create({
          data: {
            userId: receiverId,
            title,
            content,
            identifier: resolvedIdentifier,
            payload: unifiedPayload as Prisma.InputJsonValue,
            isRead: false,
            sentAt: new Date(),
          },
        });
      } catch (dbErr: any) {
        this.logger.error(
          `Failed to persist notification log for user ${receiverId}: ${dbErr?.message ?? dbErr}`,
        );
      }

      // 5. Attempt FCM push dispatch to all active device tokens
      const receiver: ReceiverWithVendorAndStaff | null =
        await this.fetchReceiverWithTokens(receiverId);

      if (!receiver) {
        this.logger.warn(
          `[${resolvedIdentifier}] receiver=${receiverId}: user not found for push (saved to DB only).`,
        );
        return;
      }

      const allTokens = this.collectAllTokens(receiver);

      if (!allTokens.length) {
        this.logger.log(
          `[${resolvedIdentifier}] receiver=${receiverId}: 0 FCM tokens found (saved to DB only).`,
        );
        return;
      }

      const invalidTokens: string[] = [];
      let sentCount = 0;

      await Promise.all(
        allTokens.map(async (token) => {
          const success = await this.sendNotification(
            token,
            title,
            content,
            unifiedPayload,
          );
          if (success) {
            sentCount++;
          } else {
            invalidTokens.push(token);
          }
        }),
      );

      this.logger.log(
        `[${resolvedIdentifier}] receiver=${receiverId}: ${sentCount}/${allTokens.length} push notification(s) sent (${invalidTokens.length} failed).`,
      );

      if (invalidTokens.length) {
        await this.cleanupInvalidTokens(invalidTokens);
        this.logger.warn(`Cleaned up ${invalidTokens.length} invalid tokens.`);
      }
    } catch (error) {
      this.logger.error('Error sending notification to all sessions:', error);
    }
  }

  private async fetchReceiverWithTokens(
    receiverId: string,
  ): Promise<ReceiverWithVendorAndStaff | null> {
    return this.prisma.user.findUnique({
      where: { id: receiverId },
      include: {
        fcmToken: true,
        vendor: {
          include: {
            staff: {
              include: {
                user: {
                  include: { fcmToken: true },
                },
              },
            },
          },
        },
      },
    });
  }

  private collectAllTokens(receiver: ReceiverWithVendorAndStaff): string[] {
    const receiverTokens =
      receiver.fcmToken.map((token: FCMToken) => token.token) || [];

    const staffTokens =
      receiver.vendor?.staff?.flatMap((staff) =>
        staff.user.fcmToken.map((token: FCMToken) => token.token),
      ) || [];

    return [...receiverTokens, ...staffTokens];
  }

  private async cleanupInvalidTokens(tokens: string[]) {
    await this.prisma.fCMToken.deleteMany({
      where: { token: { in: tokens } },
    });
  }
}
