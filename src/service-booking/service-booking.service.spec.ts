import { Test, TestingModule } from '@nestjs/testing';
import { ServiceBookingService } from './service-booking.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { MetadataService } from 'src/metadata/metadata.service';
import { ServiceBookingGateway } from './service-booking.gateway';
import { VendorServiceService } from 'src/vendor-service/vendor-service.service';
import { FirebaseNotificationService } from 'src/firebase/firebase.notification.service';
import { TrustBadgeService } from 'src/trust-badge/trust-badge.service';

describe('ServiceBookingService', () => {
  let service: ServiceBookingService;
  let prismaMock: any;
  let responseMock: any;
  let trustBadgeServiceMock: any;

  beforeEach(async () => {
    prismaMock = {
      booking: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'sb-1',
            userId: 'user-2',
            bookedUser: { id: 'user-2', name: 'Service Customer' },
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
          ['user-2', { isTrustedCustomer: true, totalCompletedOrders: 9 }],
        ]),
      ),
      getCustomerTrustStats: jest.fn().mockResolvedValue({
        isTrustedCustomer: true,
        totalCompletedOrders: 9,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServiceBookingService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ResponseService, useValue: responseMock },
        {
          provide: MetadataService,
          useValue: { createMetaData: jest.fn().mockReturnValue({}) },
        },
        { provide: ServiceBookingGateway, useValue: {} },
        { provide: VendorServiceService, useValue: {} },
        { provide: FirebaseNotificationService, useValue: {} },
        { provide: TrustBadgeService, useValue: trustBadgeServiceMock },
      ],
    }).compile();

    service = module.get<ServiceBookingService>(ServiceBookingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('enriches bookedUser with trust badge in getServiceBookingForVendor', async () => {
    const res = {} as any;
    await service.getServiceBookingForVendor({
      vendorId: 'ven-1',
      res,
      query: {} as any,
      offset: 0,
      limit: 10,
    });

    expect(trustBadgeServiceMock.batchGetCustomerTrustStatus).toHaveBeenCalledWith(
      ['user-2'],
    );
    expect(responseMock.successResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            bookedUser: expect.objectContaining({
              isTrustedCustomer: true,
              totalCompletedOrders: 9,
              trustBadge: {
                isTrustedCustomer: true,
                totalCompletedOrders: 9,
              },
            }),
          }),
        ],
      }),
    );
  });
});
