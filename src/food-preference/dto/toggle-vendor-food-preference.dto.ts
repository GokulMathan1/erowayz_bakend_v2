import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';

export class ToggleVendorFoodPreferenceDto {
  @ApiProperty({
    description: 'Whether this food preference is enabled for the vendor',
    type: Boolean,
    example: true,
  })
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean({ message: 'isEnabled must be a boolean' })
  isEnabled: boolean;
}
