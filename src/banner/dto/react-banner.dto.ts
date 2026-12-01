import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';

export enum BannerReactionInputType {
  LIKE = 'LIKE',
  DISLIKE = 'DISLIKE',
  NONE = 'NONE',
}

export class ReactBannerDto {
  @ApiProperty({
    enum: BannerReactionInputType,
    example: BannerReactionInputType.LIKE,
    description: 'Reaction type: LIKE, DISLIKE, or NONE to remove reaction',
  })
  @IsNotEmpty()
  @IsEnum(BannerReactionInputType)
  reaction: BannerReactionInputType;
}
