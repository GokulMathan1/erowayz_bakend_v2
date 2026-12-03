import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class CartBannerItemPreferenceInputDto {
  @ApiProperty({ description: 'Item UUID inside the combo banner' })
  @IsUUID('4')
  itemId: string;

  @ApiProperty({
    description: 'FoodPreference UUIDs selected for this item inside the combo',
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  foodPreferenceIds: string[];
}

export class UpdateCartBannerPreferencesDto {
  @ApiProperty({
    description: 'Per-item food preferences for items inside this combo banner',
    type: [CartBannerItemPreferenceInputDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartBannerItemPreferenceInputDto)
  items: CartBannerItemPreferenceInputDto[];
}
