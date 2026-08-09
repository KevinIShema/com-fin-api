import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsIn, IsOptional, IsUUID, ValidateNested } from 'class-validator';

class AttendanceRecordEntryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  membershipId!: string;

  @ApiProperty({ enum: ['present', 'absent', 'excused'] })
  @IsIn(['present', 'absent', 'excused'])
  status!: string;
}

export class RecordAttendanceDto {
  // The OpenAPI contract (RecordAttendanceInput) already declared this field
  // ahead of this controller existing — the route's :meetingId path param is
  // the actual source of truth, this is accepted-and-ignored purely so
  // existing generated-SDK callers that send it don't 400 against
  // ValidationPipe's forbidNonWhitelisted:true.
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  meetingId?: string;

  @ApiProperty({ type: [AttendanceRecordEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordEntryDto)
  records!: AttendanceRecordEntryDto[];
}
