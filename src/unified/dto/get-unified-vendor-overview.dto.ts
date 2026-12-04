import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumberString, IsOptional, IsString } from 'class-validator';

export class GetUnifiedVendorOverviewDto {
  @ApiPropertyOptional({
    description: 'Start date for wallet transactions (ISO string)',
    type: String,
  })
  @IsString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({
    description: 'End date for wallet transactions (ISO string)',
    type: String,
  })
  @IsString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Pagination offset for wallet transactions, default 0',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  walletOffset?: string = '0';

  @ApiPropertyOptional({
    description: 'Pagination limit for wallet transactions, default 2',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  walletLimit?: string = '2';
}
