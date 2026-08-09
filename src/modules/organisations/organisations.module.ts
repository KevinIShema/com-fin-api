import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { OrganisationsController } from './organisations.controller';
import { OrganisationsService } from './organisations.service';
import { OrganisationLifecycleService } from './organisation-lifecycle.service';
import { OrganisationRepository } from './repositories/organisation.repository';
import { OrganisationModuleRepository } from './repositories/organisation-module.repository';

@Module({
  imports: [AuthModule, MembershipsModule],
  controllers: [OrganisationsController],
  providers: [OrganisationsService, OrganisationLifecycleService, OrganisationRepository, OrganisationModuleRepository],
  exports: [OrganisationRepository, OrganisationModuleRepository],
})
export class OrganisationsModule {}
