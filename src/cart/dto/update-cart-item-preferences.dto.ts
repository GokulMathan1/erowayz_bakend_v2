import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateCartItemPreferencesDto {
  @ApiPropertyOptional({
    description: 'List of FoodPreference UUIDs enabled for this cart item',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  foodPreferenceIds?: string[];

  @ApiPropertyOptional({
    description: 'Optional custom cooking/preparation instruction for this item',
    type: String,
  })
  @IsOptional()
  @IsString()
  instruction?: string;
}
