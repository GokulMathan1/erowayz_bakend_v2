import { Test, TestingModule } from '@nestjs/testing';
import { FavouriteService } from './favourite.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { MetadataService } from 'src/metadata/metadata.service';
import { OrderService } from 'src/order/order.service';
import { VendorService } from 'src/vendor/vendor.service';
import { UserService } from 'src/user/user.service';
import { TrustBadgeService } from 'src/trust-badge/trust-badge.service';

describe('FavouriteService', () => {
  let service: FavouriteService;
  let prismaMock: any;
  let responseMock: any;
  let trustBadgeServiceMock: any;

  beforeEach(async () => {
    prismaMock = {
      favouriteCustomerForVendor: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'fav-1',
            vendorId: 'ven-1',
            userId: 'cust-1',
            user: { id: 'cust-1', name: 'Fav Customer' },
            vendor: { id: 'ven-1' },
          },
        ]),
        create: jest.fn(),
        delete: jest.fn(),
      },
      favouriteVendorForCustomer: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        delete: jest.fn(),
      },
    };

    responseMock = {
      successResponse: jest.fn(({ data }) => data),
    };

    trustBadgeServiceMock = {
      batchGetCustomerTrustStatus: jest.fn().mockResolvedValue(
        new Map([
          ['cust-1', { isTrustedCustomer: true, totalCompletedOrders: 10 }],
        ]),
      ),
      getCustomerTrustStats: jest.fn().mockResolvedValue({
        isTrustedCustomer: true,
        totalCompletedOrders: 10,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FavouriteService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ResponseService, useValue: responseMock },
        {
          provide: MetadataService,
          useValue: { createMetaData: jest.fn().mockReturnValue({}) },
        },
        { provide: OrderService, useValue: {} },
        { provide: VendorService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: TrustBadgeService, useValue: trustBadgeServiceMock },
      ],
    }).compile();

    service = module.get<FavouriteService>(FavouriteService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('enriches favourite customer with trust badge in getFavouriteCustomerForVendor', async () => {
    const res = {} as any;
    await service.getFavouriteCustomerForVendor({
      res,
      vendorId: 'ven-1',
      query: {} as any,
      offset: 0,
      limit: 10,
    });

    expect(trustBadgeServiceMock.batchGetCustomerTrustStatus).toHaveBeenCalledWith(
      ['cust-1'],
    );
    expect(responseMock.successResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            user: expect.objectContaining({
              isTrustedCustomer: true,
              totalCompletedOrders: 10,
              trustBadge: {
                isTrustedCustomer: true,
                totalCompletedOrders: 10,
              },
            }),
          }),
        ],
      }),
    );
  });
});
