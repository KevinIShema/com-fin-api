import { Global, Module } from '@nestjs/common';
import { TenantContextService } from './tenant-context.service';
import { OrgSelectedGuard } from './guards/org-selected.guard';
import { OrganisationActiveGuard } from './guards/organisation-active.guard';
import { TenancyInterceptor } from './tenancy.interceptor';

@Global()
@Module({
  providers: [TenantContextService, OrgSelectedGuard, OrganisationActiveGuard, TenancyInterceptor],
  exports: [TenantContextService, OrgSelectedGuard, OrganisationActiveGuard, TenancyInterceptor],
})
export class TenancyModule {}
