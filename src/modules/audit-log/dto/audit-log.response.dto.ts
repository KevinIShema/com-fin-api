import { ApiProperty } from '@nestjs/swagger';

export class AuditLogEntryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ nullable: true, format: 'uuid' })
  orgId!: string | null;

  @ApiProperty({ nullable: true, format: 'uuid' })
  actorUserId!: string | null;

  @ApiProperty({ nullable: true })
  actorName!: string | null;

  @ApiProperty()
  action!: string;

  @ApiProperty()
  subjectType!: string;

  @ApiProperty({ format: 'uuid' })
  subjectId!: string;

  @ApiProperty({ nullable: true, type: Object })
  metadata!: Record<string, unknown> | null;

  @ApiProperty()
  occurredAt!: Date;
}

export class AuditLogPageResponseDto {
  @ApiProperty({ type: [AuditLogEntryResponseDto] })
  data!: AuditLogEntryResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
