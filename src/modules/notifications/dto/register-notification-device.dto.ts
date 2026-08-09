import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class RegisterNotificationDeviceDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  expoPushToken!: string;
}

export class UnregisterNotificationDeviceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expoPushToken?: string;
}
