import { Module } from '@nestjs/common';
import { OrgDashboardController } from './org-dashboard.controller';
import { OrgDashboardRepository } from './repositories/org-dashboard.repository';

@Module({
  controllers: [OrgDashboardController],
  providers: [OrgDashboardRepository],
})
export class OrgDashboardModule {}
