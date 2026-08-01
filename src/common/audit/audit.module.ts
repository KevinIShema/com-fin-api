import { Global, Module } from '@nestjs/common';
import { AuditHashChainService } from './audit-hash-chain.service';
import { AuditLogRepository } from './audit-log.repository';
import { AuditInterceptor } from './audit.interceptor';

@Global()
@Module({
  providers: [AuditHashChainService, AuditLogRepository, AuditInterceptor],
  exports: [AuditHashChainService, AuditLogRepository, AuditInterceptor],
})
export class AuditModule {}
