import { Module } from '@nestjs/common';
import { BannerService } from './banner.service';
import { BannerController } from './banner.controller';
import { VendorModule } from 'src/vendor/vendor.module';
import { ItemModule } from 'src/item/item.module';
import { KeywordModule } from 'src/keyword/keyword.module';
import { ProductUnitModule } from 'src/product-unit/product-unit.module';
import { BullModule } from '@nestjs/bull';
import { RedisModule } from 'src/redis/redis.module';

@Module({
  imports: [
    VendorModule,
    ItemModule,
    KeywordModule,
    ProductUnitModule,
    RedisModule,
    BullModule.registerQueue({
      name: 'bannerViews',
    }),
  ],
  controllers: [BannerController],
  providers: [BannerService],
  exports: [BannerService],
})
export class BannerModule {}
