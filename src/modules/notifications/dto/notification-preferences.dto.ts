import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** Matches the Member App's NotificationPreferences contract exactly (lib/api/types.ts) — same shape for both the GET response and the PATCH body. */
export class NotificationPreferencesDto {
  @ApiProperty()
  @IsBoolean()
  paymentConfirmations!: boolean;

  @ApiProperty()
  @IsBoolean()
  contributionReminders!: boolean;

  @ApiProperty()
  @IsBoolean()
  meetingReminders!: boolean;

  @ApiProperty()
  @IsBoolean()
  announcements!: boolean;
}
