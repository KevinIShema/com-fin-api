import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const CATEGORIES = ['payment_confirmation', 'contribution_reminder', 'meeting_reminder', 'announcement'];

/** Matches the Member App's AppNotification contract exactly (lib/api/types.ts). */
export class NotificationResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: CATEGORIES })
  category!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  readAt!: Date | null;
}
