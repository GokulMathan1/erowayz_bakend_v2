import { BadRequestException, Injectable } from '@nestjs/common';
import { Response } from 'express';
import { MetadataService } from 'src/metadata/metadata.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { CreateBannerBookingDto } from './dto/create-banner-booking.dto';
import { BannerService } from 'src/banner/banner.service';
import { createBookingId } from 'src/service-booking/utils/service-booking.utils';
import { ChangeBannerBookingStatusDto } from './dto/banner-booking-status.dto';
import {
  Booking,
  OrderStatus,
  Prisma,
  Staff,
  User,
  Vendor,
} from '@prisma/client';
import {
  checkValidStatus,
  extractUserAndVendorId,
} from 'src/order/utils/order.utils';
import { GetBannerBookingQueryDto } from './dto/get-banner-booking-query.dto';
import {
  buildCustomerBannerBookingWhereFilter,
  buildVendorBannerBookingWhereFilter,
} from './utils/banner-booking-utils.dto';
import { buildQueryParams } from 'src/common/functions/buildQueryParams';
import { BannerBookingGateway } from './banner-booking.gateway';
import { FirebaseNotificationService } from 'src/firebase/firebase.notification.service';
import {
  NotificationIdentifier,
  NotificationNavigationScreen,
} from 'src/notification/constants/notification.constants';
import { getNotificationContentForBannerBookingStatus } from './utils/update-banner-booking-status.utils';
import { CUSTOMER_REPORT_INLINE_SELECT } from 'src/customer-report/utils/get-customer-report.utils';
import { VENDOR_REPORT_INLINE_SELECT } from 'src/vendor-report/utils/get-vendor-report.utils';
import { GetAdminBannnerBookingQueryDto } from './dto/banner-booking-admin.dto';
import { buildAdminBannerBookingWhereFilter } from './utils/get-admin-banner-booking.utils';
import { TrustBadgeService } from 'src/trust-badge/trust-badge.service';

@Injectable()
export class BannerBookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly response: ResponseService,
    private readonly metaDataService: MetadataService,
    private readonly bannerService: BannerService,
    private readonly bannnerBookingGateway: BannerBookingGateway,
    private readonly firebaseNotificationService: FirebaseNotificationService,
    private readonly trustBadgeService: TrustBadgeService,
  ) {}

  statusFlowMap: Record<OrderStatus, OrderStatus[]> = {
    PENDING: ['IN_PROGRESS', 'CANCELLED'],
    IN_PROGRESS: ['DELIVERED', 'COMPLETED', 'CANCELLED'],
    COMPLETED: ['DELIVERED', 'CANCELLED'],
    DELIVERED: [],
    CANCELLED: [],
  };

  /*----Get call ----*/
  async getBannerBookingForUser({
    res,
    query,
    offset,
    limit,
    userId,
  }: {
    res: Response;
    query: GetBannerBookingQueryDto;
    offset: number;
    limit: number;
    userId: string;
  }) {
    const initialDate = new Date();

    const where: Prisma.BookingWhereInput =
      buildCustomerBannerBookingWhereFilter({
        userId,
        query,
      });

    const totalCount = await this.prisma.booking.count({ where });

    const orders = await this.prisma.booking.findMany({
      where,
      skip: Number(offset),
      take: Number(limit),
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        customerReport: CUSTOMER_REPORT_INLINE_SELECT,
        bannerBooking: {
          include: {
            vendor: {
              include: {
                shopInfo: {
                  include: {
                    shopCategory: true,
                    shopCity: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const queries = buildQueryParams({
      userId,
      startDate: query.startDate,
      endDate: query.endDate,
      bookedId: query.bookedId,
      orderStatus: query.orderStatus,
    });

    const meta = this.metaDataService.createMetaData({
      totalCount,
      offset,
      limit,
      path: 'service-booking/customer',
      queries,
    });

    return this.response.successResponse({
      initialDate,
      res,
      data: orders,
      meta,
      message: 'Booking retrieved successfully',
      statusCode: 200,
    });
  }

  async getBannerBookingForVendor({
    vendorId,
    res,
    query,
    offset,
    limit,
  }: {
    vendorId: string;
    res: Response;
    query: GetBannerBookingQueryDto;
    offset: number;
    limit: number;
  }) {
    const initialDate = new Date();

    const where: Prisma.BookingWhereInput = buildVendorBannerBookingWhereFilter(
      {
        vendorId,
        query,
      },
    );

    const totalCount = await this.prisma.booking.count({ where });

    const orders = await this.prisma.booking.findMany({
      where,
      skip: Number(offset),
      take: Number(limit),
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        vendorReport: VENDOR_REPORT_INLINE_SELECT,
        bookedUser: true,
        bannerBooking: {
          include: {
            vendor: {
              include: {
                shopInfo: {
                  include: {
                    shopCategory: true,
                    shopCity: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const userIds = orders.map((o) => o.userId).filter(Boolean);
    const trustMap =
      await this.trustBadgeService.batchGetCustomerTrustStatus(userIds);

    const enrichedOrders = orders.map((order) => {
      const trust = trustMap.get(order.userId);
      return {
        ...order,
        bookedUser: order.bookedUser
          ? {
              ...order.bookedUser,
              isTrustedCustomer: trust?.isTrustedCustomer ?? false,
              totalCompletedOrders: trust?.totalCompletedOrders ?? 0,
              trustBadge: trust ?? {
                isTrustedCustomer: false,
                totalCompletedOrders: 0,
              },
            }
          : null,
      };
    });

    const queries = buildQueryParams({
      vendorId,
      startDate: query.startDate,
      endDate: query.endDate,
      bookedId: query.bookedId,
      orderStatus: query.orderStatus,
    });

    const meta = this.metaDataService.createMetaData({
      totalCount,
      offset,
      limit,
      path: 'banner-booking/vendor',
      queries,
    });

    return this.response.successResponse({
      initialDate,
      res,
      data: enrichedOrders,
      meta,
      message: 'Banner retrieved successfully',
      statusCode: 200,
    });
  }

  async getBannerBookingForAdmin({
    res,
    query,
    offset,
    limit,
  }: {
    res: Response;
    query: GetAdminBannnerBookingQueryDto;
    offset: number;
    limit: number;
  }) {
    const initialDate = new Date();

    const where: Prisma.BookingWhereInput = buildAdminBannerBookingWhereFilter({
      query,
    });

    const totalCount = await this.prisma.booking.count({ where });

    const orders = await this.prisma.booking.findMany({
      where,
      skip: Number(offset),
      take: Number(limit),
      orderBy: {
        createdAt: 'asc',
      },
      include: {
        customerReport: CUSTOMER_REPORT_INLINE_SELECT,
        vendorReport: VENDOR_REPORT_INLINE_SELECT,
        bannerBooking: {
          include: {
            vendor: {
              include: {
                shopInfo: {
                  include: {
                    shopCategory: true,
                    shopCity: true,
                  },
                },
                User: true,
              },
            },
          },
        },
        bookedUser: true,
      },
    });

    const userIds = orders.map((o) => o.userId).filter(Boolean);
    const trustMap =
      await this.trustBadgeService.batchGetCustomerTrustStatus(userIds);

    const enrichedOrders = orders.map((order) => {
      const trust = trustMap.get(order.userId);
      return {
        ...order,
        bookedUser: order.bookedUser
          ? {
              ...order.bookedUser,
              isTrustedCustomer: trust?.isTrustedCustomer ?? false,
              totalCompletedOrders: trust?.totalCompletedOrders ?? 0,
              trustBadge: trust ?? {
                isTrustedCustomer: false,
                totalCompletedOrders: 0,
              },
            }
          : null,
      };
    });

    const {
      vendorName,
      startDate,
      endDate,
      userName,
      shopName,
      bookingId,
      preferredPaymentMethod,
    } = query;

    const queries = buildQueryParams({
      vendorName,
      startDate,
      endDate,
      userName,
      shopName,
      bookingId,
      preferredPaymentMethod,
    });

    const meta = this.metaDataService.createMetaData({
      totalCount,
      offset,
      limit,
      path: 'banner-booking/admin',
      queries,
    });

    return this.response.successResponse({
      initialDate,
      res,
      data: enrichedOrders,
      meta,
      message: 'Booking retrieved successfully',
      statusCode: 200,
    });
  }

  async getBannerBookingById({
    res,
    bookingId,
    userId,
    vendorId,
  }: {
    res: Response;
    bookingId: string;
    userId?: string;
    vendorId?: string;
  }) {
    const initialDate = new Date();

    //where clause
    const where: Prisma.BookingWhereInput = {
      id: bookingId,
      serviceBooking: {
        some: {},
      },
    };
    if (!userId || !vendorId) {
      throw new BadRequestException(
        'You dont have permission to access this route',
      );
    } else if (vendorId) {
      where.serviceBooking = {
        some: {
          vendorSubService: {
            service: {
              vendorId,
            },
          },
        },
      };
    } else {
      where.userId = userId;
    }

    const existingBooking = await this.prisma.booking.findFirst({
      where,
      include: {
        bannerBooking: true,
        bookedUser: true,
        ...(userId && { customerReport: CUSTOMER_REPORT_INLINE_SELECT }),
        ...(vendorId && { vendorReport: VENDOR_REPORT_INLINE_SELECT }),
      },
    });

    if (!existingBooking) {
      throw new BadRequestException(
        `Booking not found or not associated with the User`,
      );
    }

    const trustStats = existingBooking.userId
      ? await this.trustBadgeService.getCustomerTrustStats(
          existingBooking.userId,
        )
      : null;

    const enrichedBooking = {
      ...existingBooking,
      bookedUser: existingBooking.bookedUser
        ? {
            ...existingBooking.bookedUser,
            isTrustedCustomer: trustStats?.isTrustedCustomer ?? false,
            totalCompletedOrders: trustStats?.totalCompletedOrders ?? 0,
            trustBadge: trustStats ?? {
              isTrustedCustomer: false,
              totalCompletedOrders: 0,
            },
          }
        : null,
    };

    return this.response.successResponse({
      initialDate,
      res,
      data: enrichedBooking,
      message: 'Booking fetched successfully',
      statusCode: 200,
    });
  }

  /*----- create ----*/
  async createBannerBooking({
    res,
    body,
    userId,
  }: {
    res: Response;
    body: CreateBannerBookingDto;
    userId: string;
  }) {
    const initialDate = new Date();
    const { bannerId, arrivalDateTime, preferredPaymentMethod } = body;

    const banner = await this.bannerService.findBannerForBooking(bannerId);

    if (!banner) {
      throw new BadRequestException(
        'Aplogies for the reason, Banner is not found',
      );
    } else if (banner.bannerType !== 'REGULAR') {
      throw new BadRequestException(
        `Apologies for the reaon, You can't book the ${banner.name}.Try after sometime`,
      );
    } else if (
      banner.startDateTime > arrivalDateTime ||
      banner.endDateTime < arrivalDateTime
    ) {
      throw new BadRequestException(
        `Aplogies for the reason.Unfortunately your arrival time is not valid for that banner`,
      );
    }

    const bookedId = await createBookingId(this.prisma);

    const booking = await this.prisma.booking.create({
      data: {
        bookedId,
        userId,
        preferredPaymentMethod,
        bannerBooking: {
          create: {
            bannerId: banner.id,
            vendorId: banner.vendor.id,
            arrivalTime: arrivalDateTime,
            bannerName: banner.name,
            offerType: banner.offerType,
            offerValue: banner.offerValue,
            minApplyValue: banner.minApplyValue ?? 0,
            startDateTime: banner.startDateTime,
            endDateTime: banner.endDateTime,
            bgImageRef: banner.bgImageRef,
            fgImageRef: banner.fgImageRef,
          },
        },
      },
      include: {
        bannerBooking: {
          include: {
            vendor: true,
          },
        },
        bookedUser: {
          select: {
            name: true,
            nameTamil: true,
          },
        },
      },
    });

    if (booking.bannerBooking?.vendor.userId) {
      await this.bannnerBookingGateway.notifyUser(
        booking.bannerBooking?.vendor.userId,
        'bannerBookingStatus',
        booking,
      );
    }

    const vendorUserId = banner.vendor.userId;

    //sending notification
    const trustStatus =
      await this.trustBadgeService.getCustomerTrustStats(userId);
    const isTrusted = trustStatus.isTrustedCustomer;
    const trustSuffix = isTrusted ? ' 🛡️ [Trusted Customer]' : '';
    await this.firebaseNotificationService.sendNotificationToAllSession({
      receiverId: vendorUserId,
      isReceiverVendor: true,
      title: `🛒 New Booking Received!${trustSuffix}`,
      content: `You’ve received a new Booking from ${booking.bookedUser.name}${isTrusted ? ' (🛡️ Trusted Customer)' : ''}. Tap to view booking #${booking.bookedId}.`,
      vendorType: 'BANNER',
      identifier: NotificationIdentifier.NEW_BANNER_BOOKING,
      screen: NotificationNavigationScreen.BANNER_BOOKING_DETAILS,
      bookingId: booking.bookedId,
      customerName: booking.bookedUser.name,
      isTrustedCustomer: String(isTrusted),
    });

    return this.response.successResponse({
      initialDate,
      res,
      data: booking,
      statusCode: 200,
      message: 'Booking done successfully',
    });
  }

  async changeStatus({
    res,
    body,
    currentUser,
    bookingId,
  }: {
    res: Response;
    body: ChangeBannerBookingStatusDto;
    currentUser: User & { vendor?: Vendor; staff?: Staff };
    bookingId: string;
  }) {
    const { userId, vendorId } = extractUserAndVendorId(currentUser);

    const initialDate = new Date();
    //check booking by Id
    const existingBooking = await this.findBannerBookingById(
      bookingId,
      userId,
      vendorId,
    );
    if (!existingBooking) {
      throw new BadRequestException(
        'Booking not found or not associated with user',
      );
    }

    const newStatus = body.orderStatus;
    const currentStatus = existingBooking.bookingStatus;
    //check whether the status is crt
    checkValidStatus({
      userRole: currentUser.role,
      currentStatus,
      newStatus,
      statusFlowMap: this.statusFlowMap,
    });

    let updatedBooking: Booking | null = null;
    if (newStatus === 'CANCELLED') {
      updatedBooking = await this.handleBannerServiceCancelBooking({
        declinedReason: body.declinedReason,
        bookingId,
        userId,
      });
    } else {
      updatedBooking = await this.prisma.booking.update({
        where: {
          id: bookingId,
        },
        data: {
          bookingStatus: body.orderStatus,
        },
        include: {
          bannerBooking: true,
        },
      });
    }

    //notify in real time
    if (vendorId) {
      await this.bannnerBookingGateway.notifyUser(
        updatedBooking.userId,
        'bannerBookingStatus',
        updatedBooking,
      );
    } else {
      await this.bannnerBookingGateway.notifyUser(
        userId,
        'bannerBookingStatus',
        updatedBooking,
      );
    }

    //sending notitifcation
    const notificationContent = getNotificationContentForBannerBookingStatus({
      userId: currentUser.id,
      updatedBooking: existingBooking,
      status: updatedBooking.bookingStatus,
    });

    if (notificationContent) {
      const isCancelled = updatedBooking.bookingStatus === 'CANCELLED';
      await this.firebaseNotificationService.sendNotificationToAllSession({
        title: notificationContent.title,
        content: notificationContent.content,
        receiverId: notificationContent.receiverId,
        isReceiverVendor: notificationContent.isReceiverVendor,
        vendorType: 'BANNER',
        identifier: NotificationIdentifier.BANNER_BOOKING_STATUS_UPDATE,
        screen: NotificationNavigationScreen.BANNER_BOOKING_DETAILS,
        bookingId: existingBooking.bookedId,
        status: updatedBooking.bookingStatus,
        isCancelled,
      });
    }

    return this.response.successResponse({
      initialDate,
      data: updatedBooking,
      message: `Booking of ${existingBooking.bookedId} is changed to ${newStatus} successfully`,
      res,
      statusCode: 200,
    });
  }

  /*----- hepler func ----*/
  async findBannerBookingById(
    bookingId: string,
    userId: string,
    vendorId?: string,
  ) {
    const where: Prisma.BookingWhereInput = {
      id: bookingId,
    };

    if (vendorId) {
      where.bannerBooking = {
        vendorId,
      };
    } else {
      where.userId = userId;
    }

    const booking = await this.prisma.booking.findFirst({
      where,
      include: {
        bannerBooking: {
          include: {
            vendor: {
              include: {
                User: true,
              },
            },
          },
        },
      },
    });

    return booking;
  }

  async handleBannerServiceCancelBooking({
    declinedReason,
    bookingId,
    userId,
  }: {
    declinedReason: string;
    bookingId: string;
    userId: string;
  }) {
    const updatedBooking = await this.prisma.booking.update({
      where: {
        id: bookingId,
      },
      data: {
        bookingStatus: 'CANCELLED',
        declinedReason,
        declinedUser: {
          connect: {
            id: userId,
          },
        },
      },
    });

    return updatedBooking;
  }
}
