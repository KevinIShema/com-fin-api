import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LedgerModule } from '../ledger/ledger.module';
import { MembershipsController } from './memberships.controller';
import { MembershipsService } from './memberships.service';
import { MembershipRepository } from './repositories/membership.repository';
import { OrganisationStaffRepository } from './repositories/organisation-staff.repository';

@Module({
  imports: [AuthModule, LedgerModule],
  controllers: [MembershipsController],
  providers: [MembershipsService, MembershipRepository, OrganisationStaffRepository],
  exports: [MembershipsService, MembershipRepository, OrganisationStaffRepository],
})
export class MembershipsModule {}
