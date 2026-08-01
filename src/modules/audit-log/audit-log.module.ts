import { Module } from '@nestjs/common';
import { AuditLogController } from './audit-log.controller';
import { AuditLogSearchRepository } from './repositories/audit-log-search.repository';

@Module({
  controllers: [AuditLogController],
  providers: [AuditLogSearchRepository],
})
export class AuditLogSearchModule {}
