import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumberString, IsOptional, IsString, IsUUID } from 'class-validator';

export class GetUnifiedCustomerHomeDto {
  @ApiPropertyOptional({
    description: 'Filter home feed by city name (e.g., Coimbatore)',
    type: String,
  })
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional({
    description: 'Filter home feed by ShopCity UUID',
    type: String,
  })
  @IsUUID()
  @IsOptional()
  shopCityId?: string;

  @ApiPropertyOptional({
    description: 'Pagination offset, default 0',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  offset?: string = '0';

  @ApiPropertyOptional({
    description: 'Limit for popular vendors, default 100',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  vendorLimit?: string = '100';

  @ApiPropertyOptional({
    description: 'Limit for product banners, default 10',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  bannerLimit?: string = '10';

  @ApiPropertyOptional({
    description: 'Limit for popular items, default 100',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  itemLimit?: string = '100';

  @ApiPropertyOptional({
    description: 'Limit for popular categories, default 10',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  categoryLimit?: string = '10';

  @ApiPropertyOptional({
    description: 'Limit for popular product banners, default 10',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  popularBannerLimit?: string = '10';
}
