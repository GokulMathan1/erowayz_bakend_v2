import { Test, TestingModule } from '@nestjs/testing';
import { ServiceBookingGateway } from './service-booking.gateway';
import { RedisService } from 'src/redis/redis.service';
import { ConfigService } from '@nestjs/config';
import { TokenService } from 'src/token/token.service';
import { UserService } from 'src/user/user.service';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from 'src/prisma/prisma.service';

describe('ServiceBookingGateway', () => {
  let gateway: ServiceBookingGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServiceBookingGateway,
        { provide: RedisService, useValue: {} },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: TokenService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: VendorSubscriptionService, useValue: {} },
        { provide: JwtService, useValue: {} },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    gateway = module.get<ServiceBookingGateway>(ServiceBookingGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });
});
