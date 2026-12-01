import { Test, TestingModule } from '@nestjs/testing';
import { BannerBookingService } from './banner-booking.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { MetadataService } from 'src/metadata/metadata.service';
import { BannerService } from 'src/banner/banner.service';
import { BannerBookingGateway } from './banner-booking.gateway';
import { FirebaseNotificationService } from 'src/firebase/firebase.notification.service';
import { TrustBadgeService } from 'src/trust-badge/trust-badge.service';

describe('BannerBookingService', () => {
  let service: BannerBookingService;
  let prismaMock: any;
  let responseMock: any;
  let trustBadgeServiceMock: any;

  beforeEach(async () => {
    prismaMock = {
      booking: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'b-1',
            userId: 'user-1',
            bookedUser: { id: 'user-1', name: 'John Doe' },
          },
        ]),
        findFirst: jest.fn(),
      },
    };

    responseMock = {
      successResponse: jest.fn(({ data }) => data),
    };

    trustBadgeServiceMock = {
      batchGetCustomerTrustStatus: jest.fn().mockResolvedValue(
        new Map([
          ['user-1', { isTrustedCustomer: true, totalCompletedOrders: 7 }],
        ]),
      ),
      getCustomerTrustStats: jest.fn().mockResolvedValue({
        isTrustedCustomer: true,
        totalCompletedOrders: 7,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BannerBookingService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ResponseService, useValue: responseMock },
        {
          provide: MetadataService,
          useValue: { createMetaData: jest.fn().mockReturnValue({}) },
        },
        { provide: BannerService, useValue: {} },
        { provide: BannerBookingGateway, useValue: {} },
        { provide: FirebaseNotificationService, useValue: {} },
        { provide: TrustBadgeService, useValue: trustBadgeServiceMock },
      ],
    }).compile();

    service = module.get<BannerBookingService>(BannerBookingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('enriches bookedUser with trust badge in getBannerBookingForVendor', async () => {
    const res = {} as any;
    await service.getBannerBookingForVendor({
      vendorId: 'ven-1',
      res,
      query: {} as any,
      offset: 0,
      limit: 10,
    });

    expect(trustBadgeServiceMock.batchGetCustomerTrustStatus).toHaveBeenCalledWith(
      ['user-1'],
    );
    expect(responseMock.successResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            bookedUser: expect.objectContaining({
              isTrustedCustomer: true,
              totalCompletedOrders: 7,
              trustBadge: {
                isTrustedCustomer: true,
                totalCompletedOrders: 7,
              },
            }),
          }),
        ],
      }),
    );
  });
});
