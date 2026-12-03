import { ApiPropertyOptional } from '@nestjs/swagger';
import { Status } from '@prisma/client';
import { IsEnum, IsNumberString, IsOptional } from 'class-validator';

export class GetUnifiedCustomerBootstrapDto {
  @ApiPropertyOptional({
    description: 'City status filter, default ACTIVE',
    enum: Status,
  })
  @IsOptional()
  @IsEnum(Status)
  status?: Status = Status.ACTIVE;

  @ApiPropertyOptional({
    description: 'Pagination offset, default 0',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  offset?: string = '0';

  @ApiPropertyOptional({
    description: 'City pagination limit, default 100',
    type: Number,
  })
  @IsNumberString()
  @IsOptional()
  limit?: string = '100';
}
