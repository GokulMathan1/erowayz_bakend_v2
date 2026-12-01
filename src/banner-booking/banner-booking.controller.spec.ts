import { Test, TestingModule } from '@nestjs/testing';
import { BannerBookingController } from './banner-booking.controller';
import { BannerBookingService } from './banner-booking.service';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from 'src/prisma/prisma.service';
import { TokenService } from 'src/token/token.service';
import { UserService } from 'src/user/user.service';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';

describe('BannerBookingController', () => {
  let controller: BannerBookingController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BannerBookingController],
      providers: [
        { provide: BannerBookingService, useValue: {} },
        { provide: JwtService, useValue: {} },
        { provide: PrismaService, useValue: {} },
        { provide: TokenService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: VendorSubscriptionService, useValue: {} },
      ],
    }).compile();

    controller = module.get<BannerBookingController>(BannerBookingController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
