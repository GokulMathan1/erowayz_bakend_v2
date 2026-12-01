import { ApiPropertyOptional } from '@nestjs/swagger';
import { OfferType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { BannerOfferRange } from '../utils/offer-chips.utils';

export class GetPopularBannerQueryDto {
  @ApiPropertyOptional({
    type: String,
    description: 'Filter by city name or city ID',
    example: 'Chennai',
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
    description: 'Filter by keyword IDs',
    type: [String],
  })
  @IsOptional()
  @IsString({ message: 'keywordId must be a string' })
  @IsNotEmpty({ message: 'keywordIds must not be empty' })
  keywordId?: string;

  @ApiPropertyOptional({
    type: Number,
    description: 'Pagination offset, defaults to 0',
    example: 0,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Offset must not be empty' })
  offset?: string = '0';

  @ApiPropertyOptional({
    type: Number,
    description: 'Pagination limit, defaults to 10',
    example: 10,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Offset must not be empty' })
  limit?: string = '10';

  @ApiPropertyOptional({
    enum: BannerOfferRange,
    description:
      'Filter by offer chip range (e.g. PCT_1_10, PCT_GT_50, FLAT_0_50, FLAT_GT_300)',
  })
  @IsOptional()
  @IsEnum(BannerOfferRange, {
    message: `offerRange must be one of: ${Object.values(BannerOfferRange).join(', ')}`,
  })
  offerRange?: BannerOfferRange;

  @ApiPropertyOptional({
    enum: OfferType,
    description: 'Filter by offer type (PERCENTAGE or FLAT)',
  })
  @IsOptional()
  @IsEnum(OfferType, {
    message: `offerType must be one of: ${Object.values(OfferType).join(', ')}`,
  })
  offerType?: OfferType;

  @ApiPropertyOptional({
    type: Number,
    description: 'Minimum offer value filter',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minOfferValue?: number;

  @ApiPropertyOptional({
    type: Number,
    description: 'Maximum offer value filter',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxOfferValue?: number;
}
