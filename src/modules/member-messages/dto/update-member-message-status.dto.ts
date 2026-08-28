import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateMemberMessageStatusDto {
  @ApiProperty({ enum: ['pending', 'resolved', 'dismissed'] })
  @IsIn(['pending', 'resolved', 'dismissed'])
  status!: 'pending' | 'resolved' | 'dismissed';
}
