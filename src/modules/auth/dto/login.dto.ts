import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    description:
      'Email or phone number. Phone login is only accepted for plain members (com-fin-member-app) — ' +
      'platform staff and organisation staff (org_admin/treasurer/secretary) must sign in with email; ' +
      'see AuthService.login\'s staff-must-use-email check.',
    example: 'jane@example.com',
  })
  @IsString()
  identifier!: string;

  @ApiProperty()
  @IsString()
  password!: string;
}
