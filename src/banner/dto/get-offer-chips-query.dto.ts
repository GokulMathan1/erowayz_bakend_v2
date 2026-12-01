import { ApiPropertyOptional } from '@nestjs/swagger';
import { BannerType } from '@prisma/client';
import { IsBooleanString, IsEnum, IsOptional, IsString } from 'class-validator';

export class GetOfferChipsQueryDto {
  @ApiPropertyOptional({
    enum: BannerType,
    description:
      'Optional banner type filter (REGULAR for common shop, PRODUCT for service/street food)',
  })
  @IsOptional()
  @IsEnum(BannerType, {
    message: `bannerType must be one of: ${Object.values(BannerType).join(', ')}`,
  })
  bannerType?: BannerType;

  @ApiPropertyOptional({
    type: String,
    description: 'Filter by city name or city ID',
    example: 'Erode',
  })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({
    type: String,
    description: 'Filter by shop city ID',
  })
  @IsOptional()
  @IsString()
  shopCityId?: string;

  @ApiPropertyOptional({
    type: String,
    description: 'Whether to filter by active date range (defaults to true)',
    example: 'true',
  })
  @IsOptional()
  @IsBooleanString()
  inDateRange?: string = 'true';

  @ApiPropertyOptional({
    type: String,
    description:
      'If true (default), only returns chips that have count > 0. Set false to return all chips with counts.',
    example: 'true',
  })
  @IsOptional()
  @IsBooleanString()
  onlyNonZero?: string = 'true';
}
