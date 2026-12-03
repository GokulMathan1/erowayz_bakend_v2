import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  Validate,
  ValidateIf,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'ValidatePriceOnCreate', async: false })
export class ValidatePriceOnCreateConstraint
  implements ValidatorConstraintInterface
{
  validate(discountPrice: number, args: ValidationArguments) {
    const obj = args.object as CreateItemDto;
    if (obj.price < discountPrice) {
      return false;
    }
    return true;
  }

  defaultMessage() {
    return `Price must be greater than the discount price`;
  }
}

export class CreateItemDto {
  @ApiProperty({
    description: 'Name should not be empty',
    required: true,
    example: 'Mushroom Biryani',
  })
  @IsString()
  @IsNotEmpty({ message: 'Name should not be empty' })
  name: string;

  @ApiProperty({
    description: 'Name Tamil should not be empty',
    required: true,
    example: 'Mushroom Biryani',
  })
  @IsString()
  @IsOptional()
  @IsNotEmpty({ message: 'Name should not be empty' })
  nameTamil?: string;

  @ApiPropertyOptional({
    description: 'Description of the item (optional)',
    required: false,
    example: 'Delicious food item',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'Description Tamil should not be empty',
    required: true,
    example: 'Your description here',
  })
  @IsString()
  @IsOptional()
  @IsNotEmpty({ message: 'Description Tamil should not be empty' })
  descriptionTamil?: string;

  @ApiProperty({
    description:
      'Price should be greater than zero and have exactly 2 decimal places',
    required: true,
    example: 25.22,
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Price must be a valid number with up to 2 decimal places' },
  )
  @Min(1.0, { message: 'Price must be greater than zero' })
  @IsNotEmpty({ message: 'Price should not be empty' })
  price: number;

  @ApiProperty({
    description: 'Discount Price (optional)',
    required: false,
    example: 20.99,
  })
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    {
      message:
        'Discount Price must be a valid number with up to 2 decimal places',
    },
  )
  @ValidateIf((obj: CreateItemDto) => obj.discountPrice !== undefined)
  @Min(1.0, { message: 'Discount Price must be greater than zero' })
  @Validate(ValidatePriceOnCreateConstraint)
  discountPrice?: number;

  @ApiProperty({
    description: 'ProductUnitId should not be empty',
    required: true,
    example: 'Your ProductUnitId here',
  })
  @IsString()
  @IsNotEmpty({ message: 'ProductUnitId should not be empty' })
  productUnitId: string;

  @ApiProperty({
    description: 'Daily Total quantity available',
    required: true,
    example: 1.5,
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    {
      message:
        'Daily Total qty must be a valid number with up to 2 decimal places',
    },
  )
  @Min(1.0, { message: 'Daily Total qty must be greater than zero' })
  @IsNotEmpty({ message: 'Daily Total qty should not be empty' })
  dailyTotalQty: number;

  @ApiProperty({
    description: 'Minimum selling quantity',
    required: true,
    example: 1.5,
  })
  @IsNotEmpty({ message: 'MinSellingQty should not be empty' })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    {
      message:
        'MinSellingQty must be a valid number with up to 2 decimal places',
    },
  )
  @Min(1.0, { message: 'MinSellingQty must be greater than zero' })
  @ValidateIf(
    (obj: CreateItemDto) =>
      obj.minSellingQty !== undefined && obj.minSellingQty > obj.dailyTotalQty,
    {
      message: 'MinSellingQty must be less than or equal to totalQty',
    },
  )
  minSellingQty: number;

  @ApiProperty({
    description: 'Category Id (UUID format)',
    required: true,
    example: 'c5f2559b-6844-405c-ada2-90e077175e5f',
  })
  @IsString()
  @IsNotEmpty({ message: 'Category Id should not be empty' })
  categoryId: string;

  @ApiProperty({
    description: 'Sub Category Id (UUID format)',
    required: true,
    example: 'c5f2559b-6844-405c-ada2-90e077175e5f',
  })
  @IsString()
  @IsNotEmpty({ message: 'Sub Category Id should not be empty' })
  subCategoryId: string;

  @ApiPropertyOptional({
    description: 'Expiry Date of the product',
    example: '2024-09-01T00:00:00.000Z',
    required: true,
  })
  @IsOptional()
  @IsDate({
    message: 'expiryDate must be in the format of 2024-09-01T00:00:00.000Z',
  })
  expiryDate?: Date;

  @ApiProperty({
    description: 'startAvailableTime should not be empty',
    required: true,
    example: 'Mushroom Biryani',
  })
  @IsString()
  @IsOptional()
  startAvailableTime?: string;

  @ApiProperty({
    description: 'endAvailableTime should not be empty',
    required: true,
    example: 'Mushroom Biryani',
  })
  @IsString()
  @IsOptional()
  endAvailableTime?: string;

  @ApiPropertyOptional({
    description:
      'Optional FoodPreference UUIDs enabled for this item (must belong to selected subCategoryId)',
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (Array.isArray(value)) return value.filter(Boolean);
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          return Array.isArray(parsed) ? parsed.filter(Boolean) : [trimmed];
        } catch {
          return [trimmed];
        }
      }
      return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return value;
  })
  @IsArray({ message: 'foodPreferenceIds must be an array of UUIDs' })
  @IsUUID('4', { each: true, message: 'Each foodPreferenceId must be a valid UUID' })
  foodPreferenceIds?: string[];

  @ApiProperty({
    format: 'binary',
    required: true,
    type: 'string',
  })
  files: Express.Multer.File[];
}
