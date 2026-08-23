import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateMemberMessageDto {
  @ApiProperty({ example: 'Requesting permission to miss Tuesday\'s meeting' })
  @IsString()
  @MinLength(1)
  subject!: string;

  @ApiProperty({ example: 'I will be traveling for work and cannot attend. Please excuse my absence.' })
  @IsString()
  @MinLength(1)
  body!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Set when this message is about a specific meeting.' })
  @IsOptional()
  @IsUUID()
  meetingId?: string;
}
