import { Test, TestingModule } from '@nestjs/testing';
import { BannerBookingGateway } from './banner-booking.gateway';
import { RedisService } from 'src/redis/redis.service';
import { ConfigService } from '@nestjs/config';
import { TokenService } from 'src/token/token.service';
import { UserService } from 'src/user/user.service';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from 'src/prisma/prisma.service';

describe('BannerBookingGateway', () => {
  let gateway: BannerBookingGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BannerBookingGateway,
        { provide: RedisService, useValue: {} },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: TokenService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: VendorSubscriptionService, useValue: {} },
        { provide: JwtService, useValue: {} },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    gateway = module.get<BannerBookingGateway>(BannerBookingGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });
});
