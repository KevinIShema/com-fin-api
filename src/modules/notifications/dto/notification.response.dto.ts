import { ApiProperty } from '@nestjs/swagger';

export class NotificationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['payment_confirmation', 'contribution_reminder', 'meeting_reminder', 'announcement'] })
  category!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty({ nullable: true })
  readAt!: Date | null;
}

export class NotificationPreferenceDto {
  @ApiProperty()
  paymentConfirmations!: boolean;

  @ApiProperty()
  contributionReminders!: boolean;

  @ApiProperty()
  meetingReminders!: boolean;

  @ApiProperty()
  announcements!: boolean;
}
