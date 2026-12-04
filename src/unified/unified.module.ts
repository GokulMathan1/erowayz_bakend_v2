import { Module } from '@nestjs/common';
import { UnifiedController } from './unified.controller';
import { UnifiedService } from './unified.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { ResponseModule } from 'src/response/response.module';
import { MetadataModule } from 'src/metadata/metadata.module';
import { VendorRatingModule } from 'src/vendor-rating/vendor-rating.module';
import { BusinessLoadModule } from 'src/business-load/business-load.module';
import { NotificationModule } from 'src/notification/notification.module';
import { UserModule } from 'src/user/user.module';
import { WalletModule } from 'src/wallet/wallet.module';
import { VendorModule } from 'src/vendor/vendor.module';
import { BannerModule } from 'src/banner/banner.module';
import { ItemModule } from 'src/item/item.module';
import { CategoryModule } from 'src/category/category.module';
import { CityModule } from 'src/city/city.module';
import { PosterModule } from 'src/poster/poster.module';
import { CoinImageModule } from 'src/coin-image/coin-image.module';
import { ShopTimingModule } from 'src/shop-timing/shop-timing.module';

@Module({
  imports: [
    PrismaModule,
    ResponseModule,
    MetadataModule,
    VendorRatingModule,
    BusinessLoadModule,
    NotificationModule,
    UserModule,
    WalletModule,
    VendorModule,
    BannerModule,
    ItemModule,
    CategoryModule,
    CityModule,
    PosterModule,
    CoinImageModule,
    ShopTimingModule,
  ],
  controllers: [UnifiedController],
  providers: [UnifiedService],
  exports: [UnifiedService],
})
export class UnifiedModule {}
