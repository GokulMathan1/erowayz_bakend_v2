import { BadRequestException, Injectable } from '@nestjs/common';
import { Response } from 'express';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { CreateServiceBookingDto } from './dto/create-service-booking.dto';
import { createBookingId } from './utils/service-booking.utils';
import { ChangeBookingStatusDto } from './dto/service-booking-status.dto';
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
import { GetServiceBookingQueryDto } from './dto/get-service-booking-query.dto';
import {
  buildCustomerServiceBookingWhereFilter,
  buildVendorServiceBookingWhereFilter,
} from './utils/service-booking-where-filter';
import { buildQueryParams } from 'src/common/functions/buildQueryParams';
import { MetadataService } from 'src/metadata/metadata.service';
import { ServiceBookingGateway } from './service-booking.gateway';
import { createServiceBookingUtils } from './utils/create-service-booking.utils';
import { VendorServiceService } from 'src/vendor-service/vendor-service.service';
import { FirebaseNotificationService } from 'src/firebase/firebase.notification.service';
import {
  NotificationIdentifier,
  NotificationNavigationScreen,
} from 'src/notification/constants/notification.constants';
import { CUSTOMER_REPORT_INLINE_SELECT } from 'src/customer-report/utils/get-customer-report.utils';
import { VENDOR_REPORT_INLINE_SELECT } from 'src/vendor-report/utils/get-vendor-report.utils';
import { getNotificationContentForServiceBookingStatus } from './utils/update-service-booking-status.utils';
import { GetAdminServiceBookingQueryDto } from './dto/service-booking-admin.dto';
import { buildAdminServiceBookingWhereFilter } from './utils/get-admin-aervice-booking.utils';
import { TrustBadgeService } from 'src/trust-badge/trust-badge.service';

@Injectable()
export class ServiceBookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly response: ResponseService,
    private readonly metaDataService: MetadataService,
    private readonly serviceBookingGateway: ServiceBookingGateway,
    private readonly vendorServiceService: VendorServiceService,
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
  async getServiceBookingForUser({
    userId,
    res,
    query,
    offset,
    limit,
  }: {
    userId: string;
    res: Response;
    query: GetServiceBookingQueryDto;
    offset: number;
    limit: number;
  }) {
    const initialDate = new Date();

    const where: Prisma.BookingWhereInput =
      buildCustomerServiceBookingWhereFilter({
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
        serviceBooking: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            vendorSubService: {
              include: {
                service: {
                  include: {
                    vendor: {
                      include: {
                        shopInfo: {
                          include: {
                            shopCategory: true,
                            shopCity: true,
                          },
                        },
                        User: {
                          select: {
                            name: true,
                            nameTamil: true,
                            mobile: true,
                            email: true,
                          },
                        },
                        serviceVendorKeyword: {
                          select: {
                            keyword: {
                              select: {
                                name: true,
                                tamilName: true,
                              },
                            },
                          },
                        },
                      },
                    },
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

  async getServiceBookingForVendor({
    vendorId,
    res,
    query,
    offset,
    limit,
  }: {
    vendorId: string;
    res: Response;
    query: GetServiceBookingQueryDto;
    offset: number;
    limit: number;
  }) {
    const initialDate = new Date();

    const where: Prisma.BookingWhereInput =
      buildVendorServiceBookingWhereFilter({
        vendorId,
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
        vendorReport: VENDOR_REPORT_INLINE_SELECT,
        serviceBooking: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            vendorSubService: {
              include: {
                service: {
                  include: {
                    serviceOption: {
                      select: {
                        id: true,
                        name: true,
                      },
                    },
                    vendor: {
                      include: { shopInfo: true },
                    },
                  },
                },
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
      path: 'service-booking/vendor',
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

  async getServiceBookingById({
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

  async getServiceBookings({
    userId,
    vendorId,
    res,
    bookingId,
  }: {
    userId?: string;
    vendorId?: string;
    res: Response;
    bookingId: string;
  }) {
    const initialDate = new Date();

    const [booking, serviceBooking] = await Promise.all([
      this.getBookingById(bookingId, userId, vendorId),
      this.getServicBookingByBookingId(bookingId),
    ]);

    if (!booking) {
      throw new BadRequestException(
        'Booking Not found or not associated with the user',
      );
    }

    const trustStats = booking.userId
      ? await this.trustBadgeService.getCustomerTrustStats(booking.userId)
      : null;

    const enrichedBooking = {
      ...booking,
      bookedUser: booking.bookedUser
        ? {
            ...booking.bookedUser,
            isTrustedCustomer: trustStats?.isTrustedCustomer ?? false,
            totalCompletedOrders: trustStats?.totalCompletedOrders ?? 0,
            trustBadge: trustStats ?? {
              isTrustedCustomer: false,
              totalCompletedOrders: 0,
            },
          }
        : null,
    };

    return await this.response.successResponse({
      initialDate,
      res,
      message: 'Order Items received successfully',
      data: { booking: enrichedBooking, serviceBooking },
      statusCode: 200,
    });
  }

  async getServiceBookingForAdmin({
    res,
    query,
    offset,
    limit,
  }: {
    res: Response;
    query: GetAdminServiceBookingQueryDto;
    offset: number;
    limit: number;
  }) {
    const initialDate = new Date();

    const where: Prisma.BookingWhereInput = buildAdminServiceBookingWhereFilter(
      {
        query,
      },
    );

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
        serviceBooking: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            vendorSubService: {
              include: {
                service: {
                  include: {
                    serviceOption: {
                      select: {
                        id: true,
                        name: true,
                      },
                    },
                    vendor: {
                      include: { shopInfo: true, User: true },
                    },
                  },
                },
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
      path: 'service-booking/admin',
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

  /*----- create -----*/
  async createServiceBooking({
    res,
    userId,
    body,
  }: {
    res: Response;
    userId: string;
    body: CreateServiceBookingDto;
  }) {
    const initialDate = new Date();
    const { serviceBookingsData, vendorSubServices, vendorUserId } =
      await createServiceBookingUtils({
        body,
        vendorServiceService: this.vendorServiceService,
      });

    const bookingId = await createBookingId(this.prisma);

    const booking = await this.prisma.booking.create({
      data: {
        userId,
        bookedId: bookingId,
        serviceBooking: {
          create: serviceBookingsData,
        },
        preferredPaymentMethod: body.preferredPaymentMethod,
      },
      include: {
        serviceBooking: true,
        bookedUser: {
          select: {
            name: true,
            nameTamil: true,
          },
        },
      },
    });

    // sending realtime data
    await this.serviceBookingGateway.notifyUser(
      vendorSubServices[0].service.vendor.userId,
      'serviceBookingStatus',
      booking,
    );

    //sending notification
    const trustStatus = await this.trustBadgeService.getCustomerTrustStats(
      booking.userId || userId,
    );
    const isTrusted = trustStatus.isTrustedCustomer;
    const trustSuffix = isTrusted ? ' 🛡️ [Trusted Customer]' : '';
    await this.firebaseNotificationService.sendNotificationToAllSession({
      receiverId: vendorUserId,
      isReceiverVendor: true,
      title: `🛒 New Booking Received!${trustSuffix}`,
      content: `You’ve received a new Booking from ${booking.bookedUser.name}${isTrusted ? ' (🛡️ Trusted Customer)' : ''}. Tap to view booking #${booking.bookedId}.`,
      vendorType: 'SERVICE',
      identifier: NotificationIdentifier.NEW_SERVICE_BOOKING,
      screen: NotificationNavigationScreen.SERVICE_BOOKING_DETAILS,
      bookingId: booking.bookedId,
      customerName: booking.bookedUser.name,
      isTrustedCustomer: String(isTrusted),
    });

    return this.response.successResponse({
      initialDate,
      res,
      statusCode: 200,
      data: booking,
      message: 'Booking created successfully',
    });
  }

  async changeStatus({
    res,
    body,
    currentUser,
    bookingId,
  }: {
    res: Response;
    body: ChangeBookingStatusDto;
    currentUser: User & { vendor?: Vendor; staff?: Staff };
    bookingId: string;
  }) {
    const { userId, vendorId } = extractUserAndVendorId(currentUser);

    const initialDate = new Date();
    //check booking by Id
    const existingBooking = await this.getBookingById(bookingId);
    if (!existingBooking) {
      throw new BadRequestException('Booking not found');
    }
    await this.checkBookingIsAssociateWithUser(
      existingBooking,
      userId,
      vendorId,
    );
    if (!existingBooking) {
      throw new BadRequestException(
        'Booking not exists or not associated with the user',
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
      updatedBooking = await this.handleServiceCancelBooking({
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
      });
    }

    //sending realtime data
    if (vendorId) {
      await this.serviceBookingGateway.notifyUser(
        updatedBooking.userId,
        'serviceBookingStatus',
        updatedBooking,
      );
    } else {
      await this.serviceBookingGateway.notifyUser(
        userId,
        'serviceBookingStatus',
        updatedBooking,
      );
    }

    //sending notitifcation
    const { title, content, receiverId, isReceiverVendor } =
      getNotificationContentForServiceBookingStatus({
        userId,
        updatedBooking: existingBooking,
        status: updatedBooking.bookingStatus,
      });
    const isCancelled = updatedBooking.bookingStatus === 'CANCELLED';
    await this.firebaseNotificationService.sendNotificationToAllSession({
      title,
      content,
      receiverId,
      isReceiverVendor,
      vendorType: 'SERVICE',
      identifier: NotificationIdentifier.SERVICE_BOOKING_STATUS_UPDATE,
      screen: NotificationNavigationScreen.SERVICE_BOOKING_DETAILS,
      bookingId: existingBooking.bookedId,
      status: updatedBooking.bookingStatus,
      isCancelled,
    });

    return this.response.successResponse({
      initialDate,
      data: updatedBooking,
      message: `Booking of ${existingBooking.bookedId} is changed to ${newStatus} successfully`,
      res,
      statusCode: 200,
    });
  }

  /*----- helper func -----*/
  async getBookingById(bookingId: string, userId?: string, vendorId?: string) {
    const where: Prisma.BookingWhereInput = {
      id: bookingId,
    };

    if (userId) {
      where.userId = userId;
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
    }

    const booking = await this.prisma.booking.findFirst({
      where,
      include: {
        bookedUser: true,
        serviceBooking: {
          include: {
            vendorSubService: {
              include: {
                service: {
                  include: {
                    vendor: {
                      include: {
                        User: true,
                      },
                    },
                  },
                },
              },
            },
          },
          take: 1,
        },
      },
    });

    return booking;
  }

  async getServicBookingByBookingId(bookingId: string) {
    const serviceBooking = await this.prisma.serviceBooking.findMany({
      where: {
        bookingId,
      },
    });
    return serviceBooking;
  }

  async checkBookingIsAssociateWithUser(
    booking: Booking,
    userId?: string,
    vendorId?: string,
  ) {
    if (vendorId) {
      const bannerItem = await this.prisma.booking.findFirst({
        where: {
          id: booking.id,
        },
        include: {
          serviceBooking: {
            include: {
              vendorSubService: {
                include: {
                  service: {
                    include: {
                      serviceOption: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (
        !bannerItem ||
        bannerItem.serviceBooking.length < 0 ||
        bannerItem.serviceBooking[0].vendorSubService.service.vendorId !==
          vendorId
      ) {
        throw new BadRequestException(
          'You dont have access to change the status of order',
        );
      }
    } else if (userId && booking.userId !== userId) {
      throw new BadRequestException(
        'You dont have access to change the status of order',
      );
    }
  }

  async handleServiceCancelBooking({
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
