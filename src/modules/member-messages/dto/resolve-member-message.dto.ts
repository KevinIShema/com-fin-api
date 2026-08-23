import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class ResolveMemberMessageDto {
  @ApiProperty({ example: 'Approved — thanks for letting us know.' })
  @IsString()
  @MinLength(1)
  resolutionNote!: string;

  @ApiPropertyOptional({ enum: ['resolved', 'dismissed'], default: 'resolved' })
  @IsOptional()
  @IsIn(['resolved', 'dismissed'])
  status?: 'resolved' | 'dismissed';
}
